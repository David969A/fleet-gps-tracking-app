import { prisma } from "../lib/prisma.js";
import { loadUtilizationAnalytics } from "./utilizationService.js";
import { getDateWindow } from "../utils/http.js";

function rounded(value, digits = 2) {
  return Number((value || 0).toFixed(digits));
}

function sum(records, getter) {
  return records.reduce((total, record) => total + (getter(record) || 0), 0);
}

function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function groupedTrend(records, dateGetter, valueGetter) {
  const totals = new Map();

  for (const record of records) {
    const key = dayKey(dateGetter(record));
    totals.set(key, (totals.get(key) || 0) + valueGetter(record));
  }

  return [...totals.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([date, value]) => ({ date, value: rounded(value) }));
}

function countTrend(records, dateGetter) {
  return groupedTrend(records, dateGetter, () => 1);
}

function buildVehicleRows(vehicles, trips, fuelEntries, maintenanceRecords, alerts) {
  return vehicles.map((vehicle) => {
    const vehicleTrips = trips.filter((trip) => trip.vehicleId === vehicle.id);
    const fuelCost = sum(
      fuelEntries.filter((entry) => entry.vehicleId === vehicle.id),
      (entry) => entry.totalCost
    );
    const maintenanceCost = sum(
      maintenanceRecords.filter((record) => record.vehicleId === vehicle.id),
      (record) => record.cost
    );
    const distanceKm = sum(vehicleTrips, (trip) => trip.distanceKm);
    const operatingCost = fuelCost + maintenanceCost;

    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      licensePlate: vehicle.licensePlate,
      status: vehicle.status,
      distanceKm: rounded(distanceKm),
      trips: vehicleTrips.length,
      fuelCost: rounded(fuelCost),
      maintenanceCost: rounded(maintenanceCost),
      operatingCost: rounded(operatingCost),
      costPerKm: distanceKm ? rounded(operatingCost / distanceKm) : 0,
      alerts: alerts.filter((alert) => alert.vehicleId === vehicle.id).length
    };
  });
}

export async function loadFleetAnalytics(organizationId, query = {}) {
  const { start, end } = getDateWindow(query);
  const vehicleFilter = query.vehicleId ? { vehicleId: query.vehicleId } : {};
  const driverFilter = query.driverId ? { driverId: query.driverId } : {};

  const dispatchJobFilter = {
    ...(query.vehicleId
      ? { routeStops: { some: { plannedRoute: { vehicleId: query.vehicleId } } } }
      : {}),
    ...(query.driverId
      ? { routeStops: { some: { plannedRoute: { driverId: query.driverId } } } }
      : {})
  };

  const [vehicles, trips, fuelEntries, maintenanceRecords, alerts, dispatchJobs, plannedRoutes] = await Promise.all([
    prisma.vehicle.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      include: {
        assignedDriver: { select: { id: true, name: true } },
        trackerDevice: { select: { id: true, deviceCode: true, status: true, lastSeenAt: true } }
      }
    }),
    prisma.trip.findMany({
      where: {
        organizationId,
        startedAt: { gte: start, lte: end },
        ...vehicleFilter,
        ...driverFilter
      },
      include: {
        vehicle: { select: { id: true, name: true, licensePlate: true } },
        driver: { select: { id: true, name: true } }
      },
      orderBy: { startedAt: "desc" }
    }),
    prisma.fuelEntry.findMany({
      where: {
        organizationId,
        entryDate: { gte: start, lte: end },
        ...vehicleFilter
      },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: { entryDate: "asc" }
    }),
    prisma.maintenanceRecord.findMany({
      where: {
        organizationId,
        completed: true,
        completedAt: { gte: start, lte: end },
        ...vehicleFilter
      },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: { completedAt: "asc" }
    }),
    prisma.alert.findMany({
      where: {
        organizationId,
        createdAt: { gte: start, lte: end },
        ...vehicleFilter
      },
      orderBy: { createdAt: "desc" }
    }),
    prisma.dispatchJob.findMany({
      where: {
        organizationId,
        OR: [
          { scheduledDate: { gte: start, lte: end } },
          { completedAt: { gte: start, lte: end } }
        ],
        ...dispatchJobFilter
      },
      include: {
        routeStops: {
          include: {
            plannedRoute: {
              select: {
                id: true,
                title: true,
                vehicleId: true,
                driverId: true,
                vehicle: { select: { id: true, licensePlate: true } }
              }
            }
          }
        }
      },
      orderBy: { scheduledDate: "asc" }
    }),
    prisma.plannedRoute.findMany({
      where: {
        organizationId,
        plannedDate: { gte: start, lte: end },
        ...vehicleFilter,
        ...driverFilter
      },
      include: {
        vehicle: { select: { id: true, name: true, licensePlate: true } },
        driver: { select: { id: true, name: true } },
        stops: true
      },
      orderBy: { plannedDate: "desc" }
    })
  ]);

  const scopedVehicles = query.vehicleId
    ? vehicles.filter((vehicle) => vehicle.id === query.vehicleId)
    : vehicles;
  const vehicleRows = buildVehicleRows(scopedVehicles, trips, fuelEntries, maintenanceRecords, alerts);
  const utilization = await loadUtilizationAnalytics(organizationId, {
    ...query,
    startDate: start.toISOString(),
    endDate: end.toISOString()
  });
  const utilizationByVehicle = new Map(utilization.rows.map((row) => [row.vehicleId, row]));
  const averageOperatingCost = vehicleRows.length
    ? sum(vehicleRows, (row) => row.operatingCost) / vehicleRows.length
    : 0;
  const utilizationCostRows = vehicleRows.map((row) => {
    const utilizationRow = utilizationByVehicle.get(row.vehicleId);
    const utilizationRate = utilizationRow?.utilizationRate || 0;

    return {
      ...row,
      utilizationRate,
      activeDays: utilizationRow?.activeDays || 0,
      movingHours: utilizationRow?.movingHours || 0,
      idleHours: utilizationRow?.idleHours || 0,
      costPerUtilizationPoint: utilizationRate ? rounded(row.operatingCost / utilizationRate) : row.operatingCost,
      efficiencyProblem:
        row.operatingCost > averageOperatingCost &&
        utilizationRate < utilization.metrics.averageFleetUtilization
    };
  });
  const highCostLowUtilization = utilizationCostRows
    .filter((row) => row.efficiencyProblem)
    .sort((first, second) => second.operatingCost - first.operatingCost);
  const totalDistanceKm = sum(trips, (trip) => trip.distanceKm);
  const totalFuelCost = sum(fuelEntries, (entry) => entry.totalCost);
  const totalMaintenanceCost = sum(maintenanceRecords, (record) => record.cost);
  const operatingCost = totalFuelCost + totalMaintenanceCost;
  const completedJobs = dispatchJobs.filter(
    (job) =>
      job.status === "COMPLETED" &&
      job.completedAt &&
      job.completedAt >= start &&
      job.completedAt <= end
  );
  const completedRoutes = plannedRoutes.filter((route) => route.status === "COMPLETED");
  const vehicleIdsWithCompletedJobs = new Set(
    completedJobs
      .flatMap((job) => job.routeStops.map((stop) => stop.plannedRoute?.vehicleId))
      .filter(Boolean)
  );
  const routeRows = plannedRoutes.map((route) => {
    const distanceDeviationKm =
      route.actualDistanceKm === null || route.actualDistanceKm === undefined
        ? null
        : rounded(route.actualDistanceKm - route.estimatedDistanceKm);
    const durationDeviationMinutes =
      route.actualDurationMinutes === null || route.actualDurationMinutes === undefined
        ? null
        : route.actualDurationMinutes - route.estimatedDurationMinutes;

    return {
      routeId: route.id,
      title: route.title,
      vehicle: route.vehicle.licensePlate,
      driver: route.driver?.name || "Unassigned",
      status: route.status,
      stopCount: route.stops.length,
      estimatedDistanceKm: rounded(route.estimatedDistanceKm),
      actualDistanceKm: rounded(route.actualDistanceKm),
      distanceDeviationKm,
      estimatedDurationMinutes: route.estimatedDurationMinutes,
      actualDurationMinutes: route.actualDurationMinutes,
      durationDeviationMinutes,
      efficiencyPercent:
        route.actualDistanceKm && route.estimatedDistanceKm
          ? rounded((route.estimatedDistanceKm / route.actualDistanceKm) * 100, 1)
          : null
    };
  });
  const routesWithBiggestDeviations = [...routeRows]
    .filter((row) => row.distanceDeviationKm !== null)
    .sort((first, second) => Math.abs(second.distanceDeviationKm) - Math.abs(first.distanceDeviationKm))
    .slice(0, 5);
  const mostExpensiveVehicle = [...vehicleRows].sort(
    (first, second) => second.operatingCost - first.operatingCost
  )[0];
  const lowestActivityVehicle = [...vehicleRows].sort(
    (first, second) => first.distanceKm - second.distanceKm
  )[0];

  return {
    period: { start, end },
    vehicles: scopedVehicles,
    trips,
    fuelEntries,
    maintenanceRecords,
    alerts,
    vehicleRows,
    metrics: {
      totalDistanceKm: rounded(totalDistanceKm),
      totalTrips: trips.length,
      totalFuelCost: rounded(totalFuelCost),
      totalMaintenanceCost: rounded(totalMaintenanceCost),
      estimatedOperatingCost: rounded(operatingCost),
      averageCostPerKm: totalDistanceKm ? rounded(operatingCost / totalDistanceKm) : 0,
      alertCount: alerts.length,
      averageTripSpeedKmh: trips.length ? rounded(sum(trips, (trip) => trip.averageSpeedKmh) / trips.length) : 0,
      jobsCompleted: completedJobs.length,
      routeCompletionRate: plannedRoutes.length ? rounded((completedRoutes.length / plannedRoutes.length) * 100, 1) : 0,
      averageJobsPerVehicle: vehicleIdsWithCompletedJobs.size
        ? rounded(completedJobs.length / vehicleIdsWithCompletedJobs.size, 1)
        : 0,
      averageRouteEfficiencyPercent: completedRoutes.length
        ? rounded(
            sum(
              completedRoutes.filter((route) => route.actualDistanceKm && route.estimatedDistanceKm),
              (route) => (route.estimatedDistanceKm / route.actualDistanceKm) * 100
            ) /
              Math.max(
                completedRoutes.filter((route) => route.actualDistanceKm && route.estimatedDistanceKm)
                  .length,
                1
              ),
            1
          )
        : 0,
      averageFleetUtilization: utilization.metrics.averageFleetUtilization,
      highCostLowUtilizationCount: highCostLowUtilization.length,
      routesWithBiggestDeviations,
      mostExpensiveVehicle: mostExpensiveVehicle || null,
      lowestActivityVehicle: lowestActivityVehicle || null
    },
    charts: {
      distanceByVehicle: vehicleRows.map((row) => ({
        name: row.licensePlate,
        distanceKm: row.distanceKm
      })),
      fuelCostTrend: groupedTrend(fuelEntries, (entry) => entry.entryDate, (entry) => entry.totalCost),
      maintenanceCostTrend: groupedTrend(
        maintenanceRecords,
        (record) => record.completedAt,
        (record) => record.cost
      ),
      activityByDay: countTrend(trips, (trip) => trip.startedAt),
      alertsByType: Object.entries(
        alerts.reduce((counts, alert) => {
          counts[alert.type] = (counts[alert.type] || 0) + 1;
          return counts;
        }, {})
      ).map(([type, count]) => ({ type, count })),
      jobsCompletedTrend: countTrend(completedJobs, (job) => job.completedAt),
      jobsByStatus: Object.entries(
        dispatchJobs.reduce((counts, job) => {
          counts[job.status] = (counts[job.status] || 0) + 1;
          return counts;
        }, {})
      ).map(([status, count]) => ({ status, count })),
      routeDistanceEfficiency: routeRows.map((row) => ({
        name: row.title,
        planned: row.estimatedDistanceKm,
        actual: row.actualDistanceKm || 0
      })),
      costVsUtilization: utilizationCostRows.map((row) => ({
        name: row.licensePlate,
        operatingCost: row.operatingCost,
        utilizationRate: row.utilizationRate
      }))
    },
    dispatch: {
      jobs: dispatchJobs,
      plannedRoutes,
      routeRows
    },
    utilization: {
      metrics: utilization.metrics,
      rows: utilizationCostRows,
      highCostLowUtilization,
      insights: utilization.insights
    }
  };
}
