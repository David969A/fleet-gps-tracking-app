import { prisma } from "../lib/prisma.js";
import { emitToOrganization } from "../lib/socket.js";
import { updateRouteProgressForVehicle } from "./dispatchService.js";
import { isInsideGeofence } from "../utils/geo.js";
import { ApiError } from "../utils/http.js";

const alertCooldownMs = 15 * 60 * 1000;
const behaviorCooldownMs = 45 * 1000;
const demoIdleThresholdPings = 3;

async function createAlertUnlessRecent(data, cooldown = true) {
  if (cooldown) {
    const recent = await prisma.alert.findFirst({
      where: {
        organizationId: data.organizationId,
        vehicleId: data.vehicleId,
        type: data.type,
        createdAt: { gte: new Date(Date.now() - alertCooldownMs) }
      }
    });

    if (recent) {
      return null;
    }
  }

  const alert = await prisma.alert.create({
    data,
    include: {
      vehicle: { select: { id: true, name: true, licensePlate: true } }
    }
  });

  emitToOrganization(data.organizationId, "alert:new", alert);
  return alert;
}

function vehicleTelemetryStatus(vehicle, speedKmh) {
  if (vehicle.status === "MAINTENANCE") {
    return "MAINTENANCE";
  }

  return speedKmh > 4 ? "MOVING" : "IDLE";
}

function headingChange(previousHeading, currentHeading) {
  if (previousHeading === null || previousHeading === undefined || currentHeading === null || currentHeading === undefined) {
    return 0;
  }

  const raw = Math.abs(currentHeading - previousHeading);
  return Math.min(raw, 360 - raw);
}

function severityFromValue(low, medium, high, value) {
  if (value >= high) return "HIGH";
  if (value >= medium) return "MEDIUM";
  return low;
}

async function createBehaviorEventUnlessRecent(data) {
  const recent = await prisma.driverBehaviorEvent.findFirst({
    where: {
      organizationId: data.organizationId,
      vehicleId: data.vehicleId,
      eventType: data.eventType,
      occurredAt: { gte: new Date(data.occurredAt.getTime() - behaviorCooldownMs) }
    }
  });

  if (recent) {
    return null;
  }

  const event = await prisma.driverBehaviorEvent.create({
    data,
    include: {
      driver: { select: { id: true, name: true } },
      vehicle: { select: { id: true, name: true, licensePlate: true } }
    }
  });

  emitToOrganization(data.organizationId, "safety:event", event);
  return event;
}

async function maybeCreateBehaviorAlert(event) {
  if (!event) {
    return null;
  }

  if (event.eventType === "SPEEDING" && event.severity === "HIGH") {
    return createAlertUnlessRecent({
      organizationId: event.organizationId,
      vehicleId: event.vehicleId,
      type: "SPEED_LIMIT",
      severity: "CRITICAL",
      message: `${event.vehicle.licensePlate} recorded severe speeding at ${Math.round(event.eventValue || 0)} km/h.`
    });
  }

  if (event.eventType === "HARSH_BRAKING") {
    const recentHarshBraking = await prisma.driverBehaviorEvent.count({
      where: {
        organizationId: event.organizationId,
        vehicleId: event.vehicleId,
        eventType: "HARSH_BRAKING",
        occurredAt: { gte: new Date(event.occurredAt.getTime() - 10 * 60 * 1000) }
      }
    });

    if (recentHarshBraking >= 3) {
      return createAlertUnlessRecent({
        organizationId: event.organizationId,
        vehicleId: event.vehicleId,
        type: "HARSH_BRAKING",
        severity: recentHarshBraking >= 5 ? "CRITICAL" : "WARNING",
        message: `${event.vehicle.licensePlate} has repeated harsh braking events in the last 10 minutes.`
      });
    }
  }

  if (event.eventType === "EXCESSIVE_IDLE") {
    return createAlertUnlessRecent({
      organizationId: event.organizationId,
      vehicleId: event.vehicleId,
      type: "LONG_IDLE",
      severity: event.severity === "HIGH" ? "CRITICAL" : "WARNING",
      message: `${event.vehicle.licensePlate} has excessive idle time of ${Math.round(event.eventValue || 0)} minutes.`
    });
  }

  return null;
}

async function detectBehaviorEvents(vehicle, point, previousPoint) {
  const eventsToCreate = [];
  const driverId = vehicle.assignedDriver?.id || null;
  const baseEvent = {
    organizationId: vehicle.organizationId,
    driverId,
    vehicleId: vehicle.id,
    latitude: point.latitude,
    longitude: point.longitude,
    occurredAt: point.recordedAt
  };

  if (point.speedKmh >= 96) {
    eventsToCreate.push({
      ...baseEvent,
      eventType: "SPEEDING",
      severity: point.speedKmh >= 115 ? "HIGH" : point.speedKmh >= 105 ? "MEDIUM" : "LOW",
      eventValue: point.speedKmh
    });
  }

  if (previousPoint) {
    const elapsedSeconds = Math.max(
      1,
      (point.recordedAt.getTime() - previousPoint.recordedAt.getTime()) / 1000
    );
    const speedDelta = point.speedKmh - previousPoint.speedKmh;

    if (elapsedSeconds <= 90 && speedDelta <= -35) {
      const drop = Math.abs(speedDelta);
      eventsToCreate.push({
        ...baseEvent,
        eventType: "HARSH_BRAKING",
        severity: severityFromValue("LOW", 42, 55, drop),
        eventValue: drop
      });
    }

    if (elapsedSeconds <= 90 && speedDelta >= 32) {
      eventsToCreate.push({
        ...baseEvent,
        eventType: "HARSH_ACCELERATION",
        severity: severityFromValue("LOW", 38, 48, speedDelta),
        eventValue: speedDelta
      });
    }

    const cornerDelta = headingChange(previousPoint.heading, point.heading);
    if (elapsedSeconds <= 90 && point.speedKmh >= 35 && cornerDelta >= 85) {
      eventsToCreate.push({
        ...baseEvent,
        eventType: "HARSH_CORNERING",
        severity: severityFromValue("LOW", 100, 125, cornerDelta),
        eventValue: cornerDelta
      });
    }
  }

  if (point.speedKmh <= 2) {
    const recentIdlePings = await prisma.locationPing.findMany({
      where: {
        vehicleId: vehicle.id,
        organizationId: vehicle.organizationId,
        recordedAt: {
          lte: point.recordedAt,
          gte: new Date(point.recordedAt.getTime() - 4 * 60 * 1000)
        }
      },
      orderBy: { recordedAt: "desc" },
      take: 6
    });

    const idleSequence = recentIdlePings.filter((ping) => ping.speedKmh <= 2);
    if (
      recentIdlePings.length >= demoIdleThresholdPings &&
      idleSequence.length >= demoIdleThresholdPings
    ) {
      const oldestIdlePing = idleSequence[idleSequence.length - 1];
      const idleMinutes = Math.max(
        1,
        (point.recordedAt.getTime() - oldestIdlePing.recordedAt.getTime()) / 60000
      );

      eventsToCreate.push({
        ...baseEvent,
        eventType: "EXCESSIVE_IDLE",
        severity: idleMinutes >= 15 ? "HIGH" : idleMinutes >= 8 ? "MEDIUM" : "LOW",
        eventValue: Number(idleMinutes.toFixed(1))
      });
    }
  }

  const createdEvents = [];
  for (const eventData of eventsToCreate) {
    const event = await createBehaviorEventUnlessRecent(eventData);
    if (event) {
      createdEvents.push(event);
      await maybeCreateBehaviorAlert(event);
    }
  }

  return createdEvents;
}

async function buildGeofenceAlerts(device, point, previousPoint) {
  if (!previousPoint) {
    return [];
  }

  const geofences = await prisma.geofence.findMany({
    where: { organizationId: device.organizationId }
  });
  const alerts = [];

  for (const geofence of geofences) {
    const wasInside = isInsideGeofence(
      { latitude: previousPoint.latitude, longitude: previousPoint.longitude },
      geofence
    );
    const isInside = isInsideGeofence(point, geofence);

    if (wasInside === isInside) {
      continue;
    }

    const alert = await createAlertUnlessRecent(
      {
        organizationId: device.organizationId,
        vehicleId: device.vehicleId,
        type: isInside ? "GEOFENCE_ENTER" : "GEOFENCE_EXIT",
        severity: "INFO",
        message: `${device.vehicle.licensePlate} ${isInside ? "entered" : "left"} ${geofence.name}.`
      },
      false
    );

    if (alert) {
      alerts.push(alert);
    }
  }

  return alerts;
}

export async function ingestLocationTelemetry(input) {
  const device = await prisma.trackerDevice.findUnique({
    where: { deviceCode: input.deviceCode },
    include: { vehicle: true }
  });

  if (!device || device.deviceToken !== input.deviceToken) {
    throw new ApiError(401, "Tracker device credentials are not valid.");
  }

  const recordedAt = input.recordedAt ? new Date(input.recordedAt) : new Date();
  const previousPoint = await prisma.locationPing.findFirst({
    where: { vehicleId: device.vehicleId },
    orderBy: { recordedAt: "desc" }
  });

  const point = {
    latitude: input.latitude,
    longitude: input.longitude,
    speedKmh: input.speedKmh,
    heading: input.heading,
    odometerKm: input.odometerKm,
    fuelLevelPercent: input.fuelLevelPercent,
    recordedAt
  };

  const [ping] = await prisma.$transaction([
    prisma.locationPing.create({
      data: {
        organizationId: device.organizationId,
        vehicleId: device.vehicleId,
        trackerDeviceId: device.id,
        ...point
      }
    }),
    prisma.trackerDevice.update({
      where: { id: device.id },
      data: { status: "ONLINE", lastSeenAt: recordedAt }
    }),
    prisma.vehicle.update({
      where: { id: device.vehicleId },
      data: {
        status: vehicleTelemetryStatus(device.vehicle, input.speedKmh),
        currentLatitude: input.latitude,
        currentLongitude: input.longitude,
        currentSpeedKmh: input.speedKmh,
        currentHeading: input.heading,
        currentOdometerKm: input.odometerKm,
        fuelLevelPercent: input.fuelLevelPercent,
        lastPingAt: recordedAt
      }
    })
  ]);

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: device.vehicleId },
    include: {
      assignedDriver: { select: { id: true, name: true } },
      trackerDevice: { select: { id: true, deviceCode: true, status: true, lastSeenAt: true } }
    }
  });

  const alerts = await buildGeofenceAlerts(device, point, previousPoint);
  const behaviorEvents = await detectBehaviorEvents(vehicle, point, previousPoint);
  const routeProgress = await updateRouteProgressForVehicle(
    device.organizationId,
    device.vehicleId,
    point
  );

  if (input.speedKmh >= 96) {
    const alert = await createAlertUnlessRecent({
      organizationId: device.organizationId,
      vehicleId: device.vehicleId,
      type: "SPEED_LIMIT",
      severity: input.speedKmh >= 115 ? "CRITICAL" : "WARNING",
      message: `${device.vehicle.licensePlate} reported ${Math.round(input.speedKmh)} km/h.`
    });

    if (alert) {
      alerts.push(alert);
    }
  }

  if (input.fuelLevelPercent !== undefined && input.fuelLevelPercent <= 15) {
    const alert = await createAlertUnlessRecent({
      organizationId: device.organizationId,
      vehicleId: device.vehicleId,
      type: "LOW_FUEL",
      severity: "WARNING",
      message: `${device.vehicle.licensePlate} fuel level is ${Math.round(input.fuelLevelPercent)}%.`
    });

    if (alert) {
      alerts.push(alert);
    }
  }

  const livePayload = { vehicle, ping };
  emitToOrganization(device.organizationId, "vehicle:location", livePayload);

  return { ...livePayload, alerts, behaviorEvents, routeProgress };
}
