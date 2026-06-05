import { prisma } from "../lib/prisma.js";
import { getDateWindow } from "../utils/http.js";

const operationalMinutesPerActiveDay = 8 * 60;
const movingSpeedThresholdKmh = 5;
const telemetryGapMinutes = 20;
const stalePingMinutes = 30;

function rounded(value, digits = 2) {
  return Number((value || 0).toFixed(digits));
}

function sum(records, getter) {
  return records.reduce((total, record) => total + (getter(record) || 0), 0);
}

function minutesBetween(start, end) {
  return Math.max(0, (new Date(end).getTime() - new Date(start).getTime()) / 60000);
}

function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function daysInWindow(start, end) {
  const startDay = new Date(start);
  startDay.setHours(0, 0, 0, 0);
  const endDay = new Date(end);
  endDay.setHours(0, 0, 0, 0);
  return Math.max(1, Math.floor((endDay.getTime() - startDay.getTime()) / 86400000) + 1);
}

function dateKeysBetween(start, end) {
  const keys = [];
  const cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);
  const last = new Date(end);
  last.setHours(0, 0, 0, 0);

  while (cursor <= last) {
    keys.push(dayKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return keys;
}

function previousWindow(start, end) {
  const durationMs = Math.max(86400000, end.getTime() - start.getTime());
  const previousEnd = new Date(start.getTime() - 1);
  const previousStart = new Date(previousEnd.getTime() - durationMs);
  return { start: previousStart, end: previousEnd };
}

function emptyDailyMap(start, end) {
  return new Map(
    dateKeysBetween(start, end).map((date) => [
      date,
      { date, movingMinutes: 0, idleMinutes: 0, distanceKm: 0, trips: 0 }
    ])
  );
}

function addDaily(dailyMap, date, patch) {
  const key = dayKey(date);
  const row = dailyMap.get(key) || { date: key, movingMinutes: 0, idleMinutes: 0, distanceKm: 0, trips: 0 };
  row.movingMinutes += patch.movingMinutes || 0;
  row.idleMinutes += patch.idleMinutes || 0;
  row.distanceKm += patch.distanceKm || 0;
  row.trips += patch.trips || 0;
  dailyMap.set(key, row);
}

function groupByVehicle(records) {
  return records.reduce((groups, record) => {
    const bucket = groups.get(record.vehicleId) || [];
    bucket.push(record);
    groups.set(record.vehicleId, bucket);
    return groups;
  }, new Map());
}

function lastSeenAt(vehicle) {
  const candidates = [vehicle.lastPingAt, vehicle.trackerDevice?.lastSeenAt]
    .filter(Boolean)
    .map((value) => new Date(value).getTime());

  if (!candidates.length) {
    return null;
  }

  return new Date(Math.max(...candidates));
}

async function loadUtilizationRowsForWindow(organizationId, query, window) {
  const { start, end } = window;
  const vehicleWhere = {
    organizationId,
    ...(query.vehicleId ? { id: query.vehicleId } : {}),
    ...(query.status ? { status: query.status } : {})
  };

  const vehicles = await prisma.vehicle.findMany({
    where: vehicleWhere,
    include: {
      assignedDriver: { select: { id: true, name: true } },
      trackerDevice: { select: { id: true, status: true, lastSeenAt: true } }
    },
    orderBy: { licensePlate: "asc" }
  });

  if (!vehicles.length) {
    return {
      rows: [],
      dailyActivityTrend: dateKeysBetween(start, end).map((date) => ({
        date,
        movingHours: 0,
        idleHours: 0,
        distanceKm: 0,
        trips: 0
      }))
    };
  }

  const vehicleIds = vehicles.map((vehicle) => vehicle.id);
  const [trips, pings] = await Promise.all([
    prisma.trip.findMany({
      where: {
        organizationId,
        vehicleId: { in: vehicleIds },
        startedAt: { gte: start, lte: end }
      },
      orderBy: { startedAt: "asc" }
    }),
    prisma.locationPing.findMany({
      where: {
        organizationId,
        vehicleId: { in: vehicleIds },
        recordedAt: { gte: start, lte: end }
      },
      orderBy: [{ vehicleId: "asc" }, { recordedAt: "asc" }]
    })
  ]);

  const tripsByVehicle = groupByVehicle(trips);
  const pingsByVehicle = groupByVehicle(pings);
  const dailyMap = emptyDailyMap(start, end);
  const periodDays = daysInWindow(start, end);
  const now = new Date();
  const windowTouchesNow = end.getTime() >= now.getTime() - 24 * 60 * 60000;

  const rows = vehicles.map((vehicle) => {
    const vehicleTrips = tripsByVehicle.get(vehicle.id) || [];
    const vehiclePings = pingsByVehicle.get(vehicle.id) || [];
    const activeDays = new Set();

    let movingMinutes = 0;
    let idleMinutes = 0;
    let offlineMinutes = 0;
    let distanceKm = 0;

    for (const trip of vehicleTrips) {
      const tripIdleMinutes = trip.idleMinutes || 0;
      const tripMovingMinutes = Math.max(0, trip.durationMinutes - tripIdleMinutes);
      activeDays.add(dayKey(trip.startedAt));
      movingMinutes += tripMovingMinutes;
      idleMinutes += tripIdleMinutes;
      distanceKm += trip.distanceKm || 0;
      addDaily(dailyMap, trip.startedAt, {
        movingMinutes: tripMovingMinutes,
        idleMinutes: tripIdleMinutes,
        distanceKm: trip.distanceKm || 0,
        trips: 1
      });
    }

    for (let index = 0; index < vehiclePings.length; index += 1) {
      const ping = vehiclePings[index];
      activeDays.add(dayKey(ping.recordedAt));

      const nextPing = vehiclePings[index + 1];
      if (!nextPing) {
        continue;
      }

      const deltaMinutes = minutesBetween(ping.recordedAt, nextPing.recordedAt);
      if (deltaMinutes <= 0) {
        continue;
      }

      if (deltaMinutes > telemetryGapMinutes) {
        offlineMinutes += Math.min(deltaMinutes, operationalMinutesPerActiveDay);
        continue;
      }

      const sampledMinutes = Math.min(deltaMinutes, telemetryGapMinutes);
      if ((ping.speedKmh || 0) >= movingSpeedThresholdKmh) {
        movingMinutes += sampledMinutes;
        addDaily(dailyMap, ping.recordedAt, { movingMinutes: sampledMinutes });
      } else {
        idleMinutes += sampledMinutes;
        addDaily(dailyMap, ping.recordedAt, { idleMinutes: sampledMinutes });
      }
    }

    const availabilityDays = activeDays.size || periodDays;
    const availableMinutes = availabilityDays * operationalMinutesPerActiveDay;
    const latestSeen = lastSeenAt(vehicle);
    const currentlyOffline =
      windowTouchesNow &&
      (!latestSeen || minutesBetween(latestSeen, now) > stalePingMinutes || vehicle.status === "OFFLINE");

    if (currentlyOffline) {
      offlineMinutes += Math.min(
        operationalMinutesPerActiveDay,
        Math.max(0, availableMinutes - movingMinutes - idleMinutes - offlineMinutes)
      );
    }

    const parkedInactiveMinutes = Math.max(0, availableMinutes - movingMinutes - idleMinutes - offlineMinutes);
    const activeOperationalMinutes = movingMinutes + idleMinutes;
    const utilizationRate = availableMinutes ? (movingMinutes / availableMinutes) * 100 : 0;
    const activityRate = availableMinutes ? (activeOperationalMinutes / availableMinutes) * 100 : 0;
    const idleSharePercent = activeOperationalMinutes ? (idleMinutes / activeOperationalMinutes) * 100 : 0;
    const averageTripDurationMinutes = vehicleTrips.length
      ? sum(vehicleTrips, (trip) => trip.durationMinutes) / vehicleTrips.length
      : 0;

    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      licensePlate: vehicle.licensePlate,
      status: vehicle.status,
      driverName: vehicle.assignedDriver?.name || "Unassigned",
      activeDays: activeDays.size,
      monitoredDays: availabilityDays,
      availableHours: rounded(availableMinutes / 60, 1),
      movingMinutes: rounded(movingMinutes, 1),
      idleMinutes: rounded(idleMinutes, 1),
      parkedInactiveMinutes: rounded(parkedInactiveMinutes, 1),
      offlineMinutes: rounded(offlineMinutes, 1),
      movingHours: rounded(movingMinutes / 60, 1),
      idleHours: rounded(idleMinutes / 60, 1),
      parkedInactiveHours: rounded(parkedInactiveMinutes / 60, 1),
      offlineHours: rounded(offlineMinutes / 60, 1),
      distanceKm: rounded(distanceKm),
      tripsCompleted: vehicleTrips.length,
      averageDailyDistanceKm: activeDays.size ? rounded(distanceKm / activeDays.size) : 0,
      averageTripDurationMinutes: rounded(averageTripDurationMinutes, 1),
      utilizationRate: rounded(utilizationRate, 1),
      activeOperationalRate: rounded(activityRate, 1),
      idleSharePercent: rounded(idleSharePercent, 1),
      utilizationBand: utilizationBand(utilizationRate, distanceKm, activeDays.size),
      currentOffline: currentlyOffline
    };
  });

  const dailyActivityTrend = [...dailyMap.values()]
    .sort((first, second) => first.date.localeCompare(second.date))
    .map((row) => ({
      date: row.date,
      movingHours: rounded(row.movingMinutes / 60, 2),
      idleHours: rounded(row.idleMinutes / 60, 2),
      distanceKm: rounded(row.distanceKm),
      trips: row.trips
    }));

  return { rows, dailyActivityTrend };
}

function utilizationBand(utilizationRate, distanceKm, activeDays) {
  if (!activeDays || utilizationRate < 10 || distanceKm < 10) return "UNDERUSED";
  if (utilizationRate >= 45) return "OVERUSED";
  if (utilizationRate >= 25) return "HEALTHY";
  return "MODERATE";
}

function buildOverview(rows, previousRows, dailyActivityTrend, period) {
  const totalAvailableHours = sum(rows, (row) => row.availableHours);
  const totalMovingHours = sum(rows, (row) => row.movingHours);
  const totalIdleHours = sum(rows, (row) => row.idleHours);
  const totalOfflineHours = sum(rows, (row) => row.offlineHours);
  const averageFleetUtilization = totalAvailableHours ? (totalMovingHours / totalAvailableHours) * 100 : 0;
  const previousAvailableHours = sum(previousRows, (row) => row.availableHours);
  const previousMovingHours = sum(previousRows, (row) => row.movingHours);
  const previousFleetUtilization = previousAvailableHours
    ? (previousMovingHours / previousAvailableHours) * 100
    : 0;

  const ranking = [...rows].sort((first, second) => second.utilizationRate - first.utilizationRate);
  const underusedVehicles = rows
    .filter((row) => row.utilizationBand === "UNDERUSED")
    .sort((first, second) => first.utilizationRate - second.utilizationRate);
  const fleetAverageDailyDistance = rows.length
    ? sum(rows, (row) => row.averageDailyDistanceKm) / rows.length
    : 0;
  const overloadedVehicles = rows
    .filter(
      (row) =>
        row.utilizationBand === "OVERUSED" ||
        (fleetAverageDailyDistance > 0 && row.averageDailyDistanceKm > fleetAverageDailyDistance * 1.35)
    )
    .sort((first, second) => second.utilizationRate - first.utilizationRate);

  return {
    period,
    formula: {
      label: "Utilization Rate = moving time / monitored operational availability * 100",
      operationalDayHours: operationalMinutesPerActiveDay / 60,
      note:
        "Availability is counted as 8 operational hours for each day with trips or telemetry. Vehicles with no activity are measured against the full selected interval."
    },
    metrics: {
      averageFleetUtilization: rounded(averageFleetUtilization, 1),
      previousFleetUtilization: rounded(previousFleetUtilization, 1),
      utilizationChangePercent: rounded(averageFleetUtilization - previousFleetUtilization, 1),
      mostUtilizedVehicle: ranking[0] || null,
      leastUtilizedVehicle: [...rows].sort((first, second) => first.utilizationRate - second.utilizationRate)[0] || null,
      totalIdleHours: rounded(totalIdleHours, 1),
      totalMovingHours: rounded(totalMovingHours, 1),
      totalOfflineHours: rounded(totalOfflineHours, 1),
      totalUnderusedVehicles: underusedVehicles.length,
      totalOverloadedVehicles: overloadedVehicles.length,
      totalDistanceKm: rounded(sum(rows, (row) => row.distanceKm)),
      totalTrips: sum(rows, (row) => row.tripsCompleted)
    },
    rows: ranking,
    underusedVehicles,
    overloadedVehicles,
    insights: buildInsights(rows, underusedVehicles, overloadedVehicles, averageFleetUtilization, previousFleetUtilization),
    charts: {
      utilizationByVehicle: rows.map((row) => ({
        name: row.licensePlate,
        utilizationRate: row.utilizationRate
      })),
      timeByVehicle: rows.map((row) => ({
        name: row.licensePlate,
        movingHours: row.movingHours,
        idleHours: row.idleHours,
        inactiveHours: row.parkedInactiveHours,
        offlineHours: row.offlineHours
      })),
      dailyActivityTrend,
      distancePerActiveDay: rows.map((row) => ({
        name: row.licensePlate,
        distanceKm: row.averageDailyDistanceKm
      }))
    }
  };
}

function buildInsights(rows, underusedVehicles, overloadedVehicles, currentAverage, previousAverage) {
  const insights = [];
  const highIdle = [...rows]
    .filter((row) => row.idleSharePercent >= 25 && row.idleHours >= 0.5)
    .sort((first, second) => second.idleSharePercent - first.idleSharePercent)[0];

  if (underusedVehicles[0]) {
    insights.push(
      `${underusedVehicles[0].licensePlate} has low utilization and may be reassigned, pooled, or reviewed before adding fleet capacity.`
    );
  }

  if (overloadedVehicles[0]) {
    insights.push(
      `${overloadedVehicles[0].licensePlate} carries the highest operational load; managers should check maintenance timing and backup capacity.`
    );
  }

  if (highIdle) {
    insights.push(
      `${highIdle.licensePlate} has high idle time relative to active work, which can indicate wasted fuel, waiting time, or dispatch bottlenecks.`
    );
  }

  if (previousAverage > 0 && currentAverage < previousAverage - 3) {
    insights.push(
      `Fleet utilization decreased by ${rounded(previousAverage - currentAverage, 1)} percentage points compared with the previous period.`
    );
  } else if (previousAverage > 0 && currentAverage > previousAverage + 3) {
    insights.push(
      `Fleet utilization improved by ${rounded(currentAverage - previousAverage, 1)} percentage points compared with the previous period.`
    );
  }

  if (!insights.length) {
    insights.push("Fleet utilization is balanced for the selected period, with no major underuse or overload signal.");
  }

  return insights;
}

export async function loadUtilizationAnalytics(organizationId, query = {}) {
  const period = getDateWindow(query, 14);
  const previous = previousWindow(period.start, period.end);
  const [currentData, previousData] = await Promise.all([
    loadUtilizationRowsForWindow(organizationId, query, period),
    loadUtilizationRowsForWindow(organizationId, query, previous)
  ]);

  return buildOverview(currentData.rows, previousData.rows, currentData.dailyActivityTrend, period);
}

export async function loadVehicleUtilization(organizationId, vehicleId, query = {}) {
  const overview = await loadUtilizationAnalytics(organizationId, { ...query, vehicleId });
  const vehicle = overview.rows.find((row) => row.vehicleId === vehicleId);

  return {
    period: overview.period,
    formula: overview.formula,
    vehicle,
    charts: {
      dailyActivityTrend: overview.charts.dailyActivityTrend,
      timeByVehicle: overview.charts.timeByVehicle,
      distancePerActiveDay: overview.charts.distancePerActiveDay
    },
    insights: overview.insights
  };
}
