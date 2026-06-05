import { prisma } from "../lib/prisma.js";
import { getDateWindow } from "../utils/http.js";

const eventLabels = {
  SPEEDING: "Speeding",
  HARSH_BRAKING: "Harsh braking",
  HARSH_ACCELERATION: "Harsh acceleration",
  EXCESSIVE_IDLE: "Excessive idle",
  HARSH_CORNERING: "Harsh cornering"
};

const severityWeights = {
  LOW: 1,
  MEDIUM: 1.45,
  HIGH: 2
};

const basePenalties = {
  SPEEDING: 2.5,
  HARSH_BRAKING: 4,
  HARSH_ACCELERATION: 3,
  EXCESSIVE_IDLE: 1,
  HARSH_CORNERING: 3
};

function rounded(value, digits = 2) {
  return Number((value || 0).toFixed(digits));
}

function dayKey(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function eventPenalty(event) {
  if (event.eventType === "EXCESSIVE_IDLE") {
    return Math.max(1, Math.ceil((event.eventValue || 5) / 5));
  }

  return (basePenalties[event.eventType] || 1) * (severityWeights[event.severity] || 1);
}

export function scoreFromEvents(events) {
  const penalty = events.reduce((total, event) => total + eventPenalty(event), 0);
  return Math.max(0, Math.round(100 - penalty));
}

function buildEventCounts(events) {
  return events.reduce(
    (counts, event) => {
      counts.total += 1;
      counts.byType[event.eventType] = (counts.byType[event.eventType] || 0) + 1;
      counts.bySeverity[event.severity] = (counts.bySeverity[event.severity] || 0) + 1;
      if (event.eventType === "SPEEDING") counts.speedingCount += 1;
      if (event.eventType === "HARSH_BRAKING") counts.harshBrakingCount += 1;
      if (event.eventType === "HARSH_ACCELERATION") counts.harshAccelerationCount += 1;
      if (event.eventType === "EXCESSIVE_IDLE") counts.idleMinutes += event.eventValue || 0;
      return counts;
    },
    {
      total: 0,
      speedingCount: 0,
      harshBrakingCount: 0,
      harshAccelerationCount: 0,
      idleMinutes: 0,
      byType: {},
      bySeverity: {}
    }
  );
}

function eventWhere(organizationId, query = {}, defaultDays = 30) {
  const { start, end } = getDateWindow(query, defaultDays);

  return {
    period: { start, end },
    where: {
      organizationId,
      occurredAt: { gte: start, lte: end },
      ...(query.driverId ? { driverId: query.driverId } : {}),
      ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      ...(query.eventType ? { eventType: query.eventType } : {}),
      ...(query.severity ? { severity: query.severity } : {})
    }
  };
}

function chartFromMap(map, labelKey, valueKey = "count") {
  return Object.entries(map).map(([key, value]) => ({
    [labelKey]: eventLabels[key] || key,
    [valueKey]: rounded(value)
  }));
}

function eventsOverTime(events) {
  const byDay = {};

  for (const event of events) {
    const key = dayKey(event.occurredAt);
    byDay[key] = (byDay[key] || 0) + 1;
  }

  return Object.entries(byDay)
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([date, count]) => ({ date, count }));
}

function buildDriverRow(driver, events) {
  const counts = buildEventCounts(events);
  const score = scoreFromEvents(events);
  const harshTotal = counts.harshBrakingCount + counts.harshAccelerationCount;

  return {
    driverId: driver.id,
    driverName: driver.name,
    assignedVehicle: driver.assignedVehicle,
    score,
    riskLevel: score < 70 ? "HIGH" : score < 85 ? "MEDIUM" : "LOW",
    totalEvents: counts.total,
    speedingCount: counts.speedingCount,
    harshBrakingCount: counts.harshBrakingCount,
    harshAccelerationCount: counts.harshAccelerationCount,
    harshEvents: harshTotal,
    idleMinutes: rounded(counts.idleMinutes),
    estimatedRiskCost: rounded(counts.speedingCount * 25 + harshTotal * 40 + counts.idleMinutes * 3.5)
  };
}

function buildVehicleRow(vehicle, events) {
  const counts = buildEventCounts(events);
  const score = scoreFromEvents(events);

  return {
    vehicleId: vehicle.id,
    vehicleName: vehicle.name,
    licensePlate: vehicle.licensePlate,
    assignedDriver: vehicle.assignedDriver,
    score,
    totalEvents: counts.total,
    speedingCount: counts.speedingCount,
    harshBrakingCount: counts.harshBrakingCount,
    harshAccelerationCount: counts.harshAccelerationCount,
    idleMinutes: rounded(counts.idleMinutes)
  };
}

async function loadDrivers(organizationId) {
  return prisma.driver.findMany({
    where: { organizationId, active: true },
    include: { assignedVehicle: { select: { id: true, name: true, licensePlate: true } } },
    orderBy: { name: "asc" }
  });
}

async function loadSafetyEvents(where, take) {
  return prisma.driverBehaviorEvent.findMany({
    where,
    include: {
      driver: { select: { id: true, name: true } },
      vehicle: { select: { id: true, name: true, licensePlate: true } }
    },
    orderBy: { occurredAt: "desc" },
    ...(take ? { take } : {})
  });
}

export async function getDriverSafetyRows(organizationId, query = {}) {
  const { period, where } = eventWhere(organizationId, query);
  const [drivers, events] = await Promise.all([loadDrivers(organizationId), loadSafetyEvents(where)]);
  const scopedDrivers = query.driverId
    ? drivers.filter((driver) => driver.id === query.driverId)
    : drivers;

  const rows = scopedDrivers.map((driver) =>
    buildDriverRow(
      driver,
      events.filter((event) => event.driverId === driver.id)
    )
  );

  return { period, rows, events };
}

export async function getSafetyOverview(organizationId, query = {}) {
  const { period, rows, events } = await getDriverSafetyRows(organizationId, query);
  const counts = buildEventCounts(events);
  const ranked = [...rows].sort((first, second) => first.score - second.score);
  const best = [...rows].sort((first, second) => second.score - first.score)[0] || null;
  const riskiest = ranked[0] || null;
  const averageScore = rows.length
    ? Math.round(rows.reduce((total, row) => total + row.score, 0) / rows.length)
    : 100;

  return {
    period,
    metrics: {
      averageFleetSafetyScore: averageScore,
      organizationSafetyScore: scoreFromEvents(events),
      riskiestDriver: riskiest,
      bestDriver: best,
      totalSpeedingEvents: counts.speedingCount,
      totalHarshBrakingEvents: counts.harshBrakingCount,
      totalHarshAccelerationEvents: counts.harshAccelerationCount,
      totalIdleMinutes: rounded(counts.idleMinutes),
      totalBehaviorEvents: counts.total,
      estimatedPreventableRiskCost: rounded(
        counts.speedingCount * 25 +
          counts.harshBrakingCount * 45 +
          counts.harshAccelerationCount * 35 +
          counts.idleMinutes * 3.5
      )
    },
    driverRows: [...rows].sort((first, second) => first.score - second.score),
    recentEvents: events.slice(0, 12),
    charts: {
      scoreByDriver: rows.map((row) => ({ name: row.driverName, score: row.score })),
      eventsByType: chartFromMap(counts.byType, "type"),
      eventsBySeverity: chartFromMap(counts.bySeverity, "severity"),
      eventsOverTime: eventsOverTime(events)
    }
  };
}

export async function getDriverSafetyDetail(organizationId, driverId, query = {}) {
  const { period, where } = eventWhere(organizationId, { ...query, driverId }, 90);
  const driver = await prisma.driver.findFirst({
    where: { id: driverId, organizationId },
    include: { assignedVehicle: { select: { id: true, name: true, licensePlate: true } } }
  });

  if (!driver) {
    return null;
  }

  const events = await loadSafetyEvents(where);
  const counts = buildEventCounts(events);
  const row = buildDriverRow(driver, events);

  return {
    period,
    driver,
    score: row,
    recentEvents: events.slice(0, 12),
    charts: {
      riskDistribution: chartFromMap(counts.byType, "type"),
      trendOverTime: eventsOverTime(events)
    }
  };
}

export async function getVehicleSafetyDetail(organizationId, vehicleId, query = {}) {
  const { period, where } = eventWhere(organizationId, { ...query, vehicleId }, 90);
  const vehicle = await prisma.vehicle.findFirst({
    where: { id: vehicleId, organizationId },
    include: { assignedDriver: { select: { id: true, name: true } } }
  });

  if (!vehicle) {
    return null;
  }

  const events = await loadSafetyEvents(where);
  const counts = buildEventCounts(events);

  return {
    period,
    vehicle,
    score: buildVehicleRow(vehicle, events),
    recentEvents: events.slice(0, 12),
    charts: {
      riskDistribution: chartFromMap(counts.byType, "type"),
      trendOverTime: eventsOverTime(events)
    }
  };
}

export async function getSafetyEvents(organizationId, query = {}) {
  const { period, where } = eventWhere(organizationId, query, 30);
  const events = await loadSafetyEvents(where, Math.min(Number(query.limit || 200), 500));
  return { period, events };
}
