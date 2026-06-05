import { prisma } from "../lib/prisma.js";
import { emitToOrganization } from "../lib/socket.js";
import { distanceMeters } from "../utils/geo.js";
import { ApiError } from "../utils/http.js";

const stopArrivalRadiusMeters = 180;
const assumedUrbanSpeedKmh = 32;
const serviceMinutesPerStop = 8;

function rounded(value, digits = 2) {
  return Number((value || 0).toFixed(digits));
}

function dateOnlyWindow(value = new Date()) {
  const date = new Date(value);
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

function pointFromVehicle(vehicle) {
  if (vehicle?.currentLatitude == null || vehicle?.currentLongitude == null) {
    return null;
  }

  return { latitude: vehicle.currentLatitude, longitude: vehicle.currentLongitude };
}

function stopPoint(stop) {
  return { latitude: stop.latitude, longitude: stop.longitude };
}

function orderedStops(stops) {
  return [...stops].sort((first, second) => first.stopOrder - second.stopOrder);
}

function estimateRoute(stops, vehicle) {
  const ordered = orderedStops(stops);

  if (!ordered.length) {
    return { estimatedDistanceKm: 0, estimatedDurationMinutes: 0 };
  }

  let distance = 0;
  let previousPoint = pointFromVehicle(vehicle) || stopPoint(ordered[0]);

  for (const stop of ordered) {
    const currentPoint = stopPoint(stop);
    distance += distanceMeters(previousPoint, currentPoint) / 1000;
    previousPoint = currentPoint;
  }

  const duration = Math.round((distance / assumedUrbanSpeedKmh) * 60 + ordered.length * serviceMinutesPerStop);

  return {
    estimatedDistanceKm: rounded(distance),
    estimatedDurationMinutes: duration
  };
}

function nearestNeighborStops(jobs, vehicle) {
  const unvisited = jobs.map((job) => ({ ...job }));
  const result = [];
  let currentPoint = pointFromVehicle(vehicle) || {
    latitude: unvisited[0]?.latitude || 44.4268,
    longitude: unvisited[0]?.longitude || 26.1025
  };

  while (unvisited.length) {
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    unvisited.forEach((job, index) => {
      const distance = distanceMeters(currentPoint, {
        latitude: job.latitude,
        longitude: job.longitude
      });

      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });

    const [next] = unvisited.splice(bestIndex, 1);
    result.push(next);
    currentPoint = { latitude: next.latitude, longitude: next.longitude };
  }

  return result;
}

function routeInclude() {
  return {
    vehicle: { select: { id: true, name: true, licensePlate: true, currentLatitude: true, currentLongitude: true, currentSpeedKmh: true, lastPingAt: true } },
    driver: { select: { id: true, name: true, phone: true } },
    stops: {
      include: { dispatchJob: true },
      orderBy: { stopOrder: "asc" }
    }
  };
}

async function ensureVehicle(organizationId, vehicleId) {
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });

  if (!vehicle) {
    throw new ApiError(400, "Vehicle does not belong to this organization.");
  }

  return vehicle;
}

async function ensureDriver(organizationId, driverId) {
  if (!driverId) {
    return null;
  }

  const driver = await prisma.driver.findFirst({ where: { id: driverId, organizationId } });

  if (!driver) {
    throw new ApiError(400, "Driver does not belong to this organization.");
  }

  return driver;
}

async function ensureRoute(organizationId, routeId) {
  const route = await prisma.plannedRoute.findFirst({
    where: { id: routeId, organizationId },
    include: routeInclude()
  });

  if (!route) {
    throw new ApiError(404, "Planned route was not found.");
  }

  return route;
}

async function ensureJob(organizationId, jobId) {
  const job = await prisma.dispatchJob.findFirst({ where: { id: jobId, organizationId } });

  if (!job) {
    throw new ApiError(400, "Dispatch job does not belong to this organization.");
  }

  return job;
}

async function updateRouteEstimate(routeId) {
  const route = await prisma.plannedRoute.findUnique({
    where: { id: routeId },
    include: routeInclude()
  });

  const estimate = estimateRoute(route.stops, route.vehicle);

  return prisma.plannedRoute.update({
    where: { id: routeId },
    data: estimate,
    include: routeInclude()
  });
}

export async function getDispatchDashboard(organizationId) {
  const { start, end } = dateOnlyWindow();
  const [todayRoutes, pendingJobs, completedToday, delayedOrFailedJobs, routeCounts] = await Promise.all([
    prisma.plannedRoute.findMany({
      where: { organizationId, plannedDate: { gte: start, lt: end } },
      include: {
        vehicle: { select: { id: true, licensePlate: true, name: true } },
        driver: { select: { id: true, name: true } },
        stops: true
      },
      orderBy: { plannedDate: "asc" },
      take: 6
    }),
    prisma.dispatchJob.count({
      where: { organizationId, status: { in: ["PENDING", "ASSIGNED", "IN_PROGRESS"] } }
    }),
    prisma.dispatchJob.count({
      where: { organizationId, status: "COMPLETED", completedAt: { gte: start, lt: end } }
    }),
    prisma.dispatchJob.count({
      where: {
        organizationId,
        OR: [
          { status: { in: ["FAILED", "CANCELED"] } },
          { status: { in: ["PENDING", "ASSIGNED", "IN_PROGRESS"] }, scheduledDate: { lt: start } }
        ]
      }
    }),
    prisma.plannedRoute.groupBy({
      by: ["status"],
      where: { organizationId, plannedDate: { gte: start, lt: end } },
      _count: { _all: true }
    })
  ]);

  const totalRoutes = routeCounts.reduce((total, item) => total + item._count._all, 0);
  const completedRoutes = routeCounts.find((item) => item.status === "COMPLETED")?._count._all || 0;

  return {
    todayRoutes,
    pendingJobs,
    completedJobsToday: completedToday,
    delayedOrFailedJobs,
    routeCompletionRate: totalRoutes ? rounded((completedRoutes / totalRoutes) * 100, 1) : 0
  };
}

export async function listJobs(organizationId, query = {}) {
  const where = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.priority ? { priority: query.priority } : {}),
    ...(query.date ? dateOnlyFilter("scheduledDate", query.date) : {})
  };

  return prisma.dispatchJob.findMany({
    where,
    include: {
      routeStops: {
        include: { plannedRoute: { select: { id: true, title: true, status: true } } },
        orderBy: { stopOrder: "asc" }
      }
    },
    orderBy: [{ scheduledDate: "asc" }, { priority: "desc" }]
  });
}

function dateOnlyFilter(field, date) {
  const { start, end } = dateOnlyWindow(date);
  return { [field]: { gte: start, lt: end } };
}

export async function createRoute(organizationId, input) {
  const vehicle = await ensureVehicle(organizationId, input.vehicleId);
  await ensureDriver(organizationId, input.driverId);

  let sequencedJobs = [];
  if (input.jobIds?.length) {
    const uniqueJobIds = new Set(input.jobIds);
    if (uniqueJobIds.size !== input.jobIds.length) {
      throw new ApiError(400, "A dispatch job can only be added to a route once.");
    }

    const jobs = await prisma.dispatchJob.findMany({
      where: { id: { in: input.jobIds }, organizationId }
    });

    if (jobs.length !== uniqueJobIds.size) {
      throw new ApiError(400, "Every selected dispatch job must belong to this organization.");
    }

    const jobsById = new Map(jobs.map((job) => [job.id, job]));
    const orderedJobs = input.jobIds.map((jobId) => jobsById.get(jobId));
    sequencedJobs = input.optimize ? nearestNeighborStops(orderedJobs, vehicle) : orderedJobs;
  }

  const route = await prisma.plannedRoute.create({
    data: {
      organizationId,
      title: input.title,
      vehicleId: input.vehicleId,
      driverId: input.driverId || null,
      plannedDate: new Date(input.plannedDate),
      status: input.status || "DRAFT"
    }
  });

  if (sequencedJobs.length) {
    await prisma.plannedRouteStop.createMany({
      data: sequencedJobs.map((job, index) => ({
        plannedRouteId: route.id,
        dispatchJobId: job.id,
        stopOrder: index + 1,
        latitude: job.latitude,
        longitude: job.longitude,
        address: job.address,
        expectedArrivalTime: expectedArrival(input.plannedDate, index)
      }))
    });
    await prisma.dispatchJob.updateMany({
      where: { id: { in: sequencedJobs.map((job) => job.id) }, status: { in: ["PENDING", "ASSIGNED"] } },
      data: { status: route.status === "ACTIVE" ? "IN_PROGRESS" : "ASSIGNED" }
    });
  }

  return updateRouteEstimate(route.id);
}

function expectedArrival(plannedDate, index) {
  const date = new Date(plannedDate);
  date.setHours(9, 0, 0, 0);
  date.setMinutes(date.getMinutes() + index * 24);
  return date;
}

export async function addStop(organizationId, routeId, input) {
  const route = await ensureRoute(organizationId, routeId);
  let stopData;

  if (input.dispatchJobId) {
    const job = await ensureJob(organizationId, input.dispatchJobId);
    stopData = {
      dispatchJobId: job.id,
      latitude: job.latitude,
      longitude: job.longitude,
      address: job.address,
      expectedArrivalTime: input.expectedArrivalTime ? new Date(input.expectedArrivalTime) : null
    };
  } else {
    stopData = {
      latitude: input.latitude,
      longitude: input.longitude,
      address: input.address,
      expectedArrivalTime: input.expectedArrivalTime ? new Date(input.expectedArrivalTime) : null
    };
  }

  const nextOrder = Math.max(0, ...route.stops.map((stop) => stop.stopOrder)) + 1;
  const requestedOrder = Math.min(input.stopOrder || nextOrder, nextOrder);
  const stop = await prisma.$transaction(async (tx) => {
    if (requestedOrder < nextOrder) {
      const stopsToShift = orderedStops(route.stops).filter((item) => item.stopOrder >= requestedOrder);

      for (const [index, item] of stopsToShift.entries()) {
        await tx.plannedRouteStop.update({
          where: { id: item.id },
          data: { stopOrder: -1000 - index }
        });
      }

      for (const item of stopsToShift) {
        await tx.plannedRouteStop.update({
          where: { id: item.id },
          data: { stopOrder: item.stopOrder + 1 }
        });
      }
    }

    return tx.plannedRouteStop.create({
      data: {
        plannedRouteId: route.id,
        stopOrder: requestedOrder,
        ...stopData
      }
    });
  });

  if (stop.dispatchJobId) {
    await prisma.dispatchJob.update({
      where: { id: stop.dispatchJobId },
      data: { status: "ASSIGNED" }
    });
  }

  return updateRouteEstimate(route.id);
}

export async function reorderStops(organizationId, routeId, stopIds) {
  const route = await ensureRoute(organizationId, routeId);
  const routeStopIds = new Set(route.stops.map((stop) => stop.id));

  if (stopIds.length !== route.stops.length || stopIds.some((id) => !routeStopIds.has(id))) {
    throw new ApiError(400, "Reorder payload must contain every stop from this route exactly once.");
  }

  if (new Set(stopIds).size !== stopIds.length) {
    throw new ApiError(400, "Reorder payload cannot contain duplicate stops.");
  }

  await prisma.$transaction(async (tx) => {
    for (const [index, stopId] of stopIds.entries()) {
      await tx.plannedRouteStop.update({
        where: { id: stopId },
        data: { stopOrder: -1000 - index }
      });
    }

    for (const [index, stopId] of stopIds.entries()) {
      await tx.plannedRouteStop.update({
        where: { id: stopId },
        data: { stopOrder: index + 1 }
      });
    }
  });

  return updateRouteEstimate(routeId);
}

export async function removeStop(organizationId, routeId, stopId) {
  const route = await ensureRoute(organizationId, routeId);
  const stop = route.stops.find((item) => item.id === stopId);

  if (!stop) {
    throw new ApiError(404, "Route stop was not found.");
  }

  await prisma.plannedRouteStop.delete({ where: { id: stop.id } });

  if (stop.dispatchJobId) {
    await prisma.dispatchJob.update({
      where: { id: stop.dispatchJobId },
      data: { status: "PENDING" }
    });
  }

  const remaining = route.stops.filter((item) => item.id !== stopId);
  await prisma.$transaction(
    orderedStops(remaining).map((item, index) =>
      prisma.plannedRouteStop.update({ where: { id: item.id }, data: { stopOrder: index + 1 } })
    )
  );

  return updateRouteEstimate(routeId);
}

export async function updateRoute(organizationId, routeId, input) {
  await ensureRoute(organizationId, routeId);

  if (input.vehicleId) {
    await ensureVehicle(organizationId, input.vehicleId);
  }

  if (input.driverId !== undefined) {
    await ensureDriver(organizationId, input.driverId);
  }

  await prisma.plannedRoute.update({
    where: { id: routeId },
    data: {
      ...input,
      ...(input.plannedDate ? { plannedDate: new Date(input.plannedDate) } : {})
    }
  });

  return input.vehicleId ? updateRouteEstimate(routeId) : ensureRoute(organizationId, routeId);
}

export async function assignRoute(organizationId, routeId, input) {
  await ensureRoute(organizationId, routeId);
  await ensureVehicle(organizationId, input.vehicleId);
  await ensureDriver(organizationId, input.driverId);

  await prisma.plannedRoute.update({
    where: { id: routeId },
    data: {
      vehicleId: input.vehicleId,
      driverId: input.driverId || null,
      status: "ASSIGNED"
    }
  });

  return updateRouteEstimate(routeId);
}

export async function startRoute(organizationId, routeId) {
  const route = await ensureRoute(organizationId, routeId);
  await prisma.$transaction([
    prisma.plannedRoute.update({ where: { id: route.id }, data: { status: "ACTIVE" } }),
    prisma.dispatchJob.updateMany({
      where: {
        id: { in: route.stops.map((stop) => stop.dispatchJobId).filter(Boolean) },
        status: { in: ["PENDING", "ASSIGNED"] }
      },
      data: { status: "IN_PROGRESS" }
    })
  ]);

  return ensureRoute(organizationId, routeId);
}

export async function completeRoute(organizationId, routeId, input = {}) {
  const route = await ensureRoute(organizationId, routeId);
  const completedAt = new Date();
  const actualDistanceKm = input.actualDistanceKm ?? rounded(route.estimatedDistanceKm * 1.06);
  const actualDurationMinutes =
    input.actualDurationMinutes ?? Math.round(route.estimatedDurationMinutes * 1.12);
  const jobIds = route.stops.map((stop) => stop.dispatchJobId).filter(Boolean);

  await prisma.$transaction([
    prisma.plannedRoute.update({
      where: { id: route.id },
      data: {
        status: "COMPLETED",
        actualDistanceKm,
        actualDurationMinutes
      }
    }),
    prisma.plannedRouteStop.updateMany({
      where: { plannedRouteId: route.id, status: { in: ["PENDING", "ARRIVED"] } },
      data: { status: "COMPLETED", actualArrivalTime: completedAt }
    }),
    prisma.dispatchJob.updateMany({
      where: { id: { in: jobIds }, status: { notIn: ["FAILED", "CANCELED"] } },
      data: { status: "COMPLETED", completedAt }
    })
  ]);

  return ensureRoute(organizationId, routeId);
}

export async function completeJob(organizationId, jobId) {
  const job = await ensureJob(organizationId, jobId);
  const completedAt = new Date();

  await prisma.$transaction([
    prisma.dispatchJob.update({
      where: { id: job.id },
      data: { status: "COMPLETED", completedAt }
    }),
    prisma.plannedRouteStop.updateMany({
      where: { dispatchJobId: job.id },
      data: { status: "COMPLETED", actualArrivalTime: completedAt }
    })
  ]);

  return prisma.dispatchJob.findUnique({
    where: { id: job.id },
    include: { routeStops: { include: { plannedRoute: true } } }
  });
}

export async function updateStopStatus(organizationId, routeId, stopId, status) {
  const route = await ensureRoute(organizationId, routeId);
  const stop = route.stops.find((item) => item.id === stopId);

  if (!stop) {
    throw new ApiError(404, "Route stop was not found.");
  }

  const actualArrivalTime = ["ARRIVED", "COMPLETED"].includes(status)
    ? stop.actualArrivalTime || new Date()
    : stop.actualArrivalTime;

  const updatedStop = await prisma.plannedRouteStop.update({
    where: { id: stop.id },
    data: { status, actualArrivalTime },
    include: { dispatchJob: true }
  });

  if (updatedStop.dispatchJobId) {
    const nextJobStatus =
      status === "COMPLETED"
        ? "COMPLETED"
        : status === "SKIPPED"
          ? "FAILED"
          : status === "PENDING"
            ? "ASSIGNED"
            : "IN_PROGRESS";

    await prisma.dispatchJob.update({
      where: { id: updatedStop.dispatchJobId },
      data: {
        status: nextJobStatus,
        ...(status === "COMPLETED" ? { completedAt: actualArrivalTime } : {})
      }
    });
  }

  return ensureRoute(organizationId, routeId);
}

export async function updateRouteProgressForVehicle(organizationId, vehicleId, point) {
  const activeRoute = await prisma.plannedRoute.findFirst({
    where: { organizationId, vehicleId, status: "ACTIVE" },
    include: routeInclude(),
    orderBy: { plannedDate: "asc" }
  });

  if (!activeRoute) {
    return null;
  }

  const pendingStops = activeRoute.stops.filter((stop) => stop.status === "PENDING");
  if (!pendingStops.length) {
    return null;
  }

  const closeStopIndex = pendingStops.findIndex(
    (stop) => distanceMeters(point, stopPoint(stop)) <= stopArrivalRadiusMeters
  );

  if (closeStopIndex < 0) {
    const nearestDistanceMeters = Math.min(
      ...pendingStops.map((stop) => distanceMeters(point, stopPoint(stop)))
    );

    if (nearestDistanceMeters > 1800) {
      return { routeId: activeRoute.id, status: "DEVIATING", nearestDistanceMeters };
    }

    return null;
  }

  const reachedStop = pendingStops[closeStopIndex];
  const skippedStops = pendingStops.slice(0, closeStopIndex);
  const now = new Date(point.recordedAt || new Date());

  await prisma.$transaction([
    ...skippedStops.map((stop) =>
      prisma.plannedRouteStop.update({
        where: { id: stop.id },
        data: { status: "SKIPPED" }
      })
    ),
    ...(skippedStops.some((stop) => stop.dispatchJobId)
      ? [
          prisma.dispatchJob.updateMany({
            where: { id: { in: skippedStops.map((stop) => stop.dispatchJobId).filter(Boolean) } },
            data: { status: "FAILED" }
          })
        ]
      : []),
    prisma.plannedRouteStop.update({
      where: { id: reachedStop.id },
      data: { status: "ARRIVED", actualArrivalTime: now }
    }),
    ...(reachedStop.dispatchJobId
      ? [
          prisma.dispatchJob.update({
            where: { id: reachedStop.dispatchJobId },
            data: { status: "IN_PROGRESS" }
          })
        ]
      : [])
  ]);

  const payload = {
    routeId: activeRoute.id,
    routeTitle: activeRoute.title,
    reachedStopId: reachedStop.id,
    skippedStopIds: skippedStops.map((stop) => stop.id),
    vehicleId,
    arrivedAt: now
  };

  emitToOrganization(organizationId, "route:progress", payload);
  return payload;
}

export function routeIncludeDefinition() {
  return routeInclude();
}
