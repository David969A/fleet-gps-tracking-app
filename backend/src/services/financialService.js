import { prisma } from "../lib/prisma.js";
import { getDateWindow } from "../utils/http.js";
import { loadUtilizationAnalytics } from "./utilizationService.js";

export const expenseCategories = [
  "FUEL",
  "MAINTENANCE",
  "INSURANCE",
  "LEASING",
  "TAX",
  "TOLL",
  "PARKING",
  "OTHER"
];

function rounded(value, digits = 2) {
  return Number((value || 0).toFixed(digits));
}

function sum(records, getter) {
  return records.reduce((total, record) => total + (getter(record) || 0), 0);
}

function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function previousWindow(start, end) {
  const durationMs = Math.max(86400000, end.getTime() - start.getTime());
  const previousEnd = new Date(start.getTime() - 1);
  const previousStart = new Date(previousEnd.getTime() - durationMs);
  return { start: previousStart, end: previousEnd };
}

function groupedTrend(records, dateGetter, valueGetter, key = "value") {
  const totals = new Map();

  for (const record of records) {
    const date = dayKey(dateGetter(record));
    totals.set(date, (totals.get(date) || 0) + valueGetter(record));
  }

  return [...totals.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([date, value]) => ({ date, [key]: rounded(value) }));
}

function revenueValue(record) {
  return record.actualRevenue ?? record.estimatedRevenue ?? 0;
}

function categoryLabel(category) {
  return String(category || "").toUpperCase();
}

function buildExpenseEvents({ fuelEntries, maintenanceRecords, expenses }) {
  const fuelEvents = fuelEntries.map((entry) => ({
    id: `fuel-${entry.id}`,
    source: "Fuel receipt",
    vehicleId: entry.vehicleId,
    vehicle: entry.vehicle,
    category: "FUEL",
    amount: entry.totalCost,
    expenseDate: entry.entryDate,
    description: entry.notes || "Fuel entry"
  }));

  const maintenanceEvents = maintenanceRecords.map((record) => ({
    id: `maintenance-${record.id}`,
    source: "Maintenance record",
    vehicleId: record.vehicleId,
    vehicle: record.vehicle,
    category: "MAINTENANCE",
    amount: record.cost,
    expenseDate: record.completedAt || record.dueDate || record.createdAt,
    description: record.title
  }));

  const genericEvents = expenses.map((expense) => ({
    id: expense.id,
    source: "Expense",
    vehicleId: expense.vehicleId,
    vehicle: expense.vehicle,
    category: expense.category,
    amount: expense.amount,
    expenseDate: expense.expenseDate,
    description: expense.description || categoryLabel(expense.category)
  }));

  return [...fuelEvents, ...maintenanceEvents, ...genericEvents].sort(
    (first, second) => new Date(second.expenseDate) - new Date(first.expenseDate)
  );
}

function categoryTotals(expenseEvents) {
  const totals = new Map(expenseCategories.map((category) => [category, 0]));

  for (const event of expenseEvents) {
    totals.set(event.category, (totals.get(event.category) || 0) + event.amount);
  }

  return [...totals.entries()]
    .map(([category, amount]) => ({ category, amount: rounded(amount) }))
    .filter((row) => row.amount > 0)
    .sort((first, second) => second.amount - first.amount);
}

async function loadFinancialWindow(organizationId, query, window) {
  const { start, end } = window;
  const category = expenseCategories.includes(query.category) ? query.category : undefined;
  const vehicleWhere = {
    organizationId,
    ...(query.vehicleId ? { id: query.vehicleId } : {}),
    ...(query.status ? { status: query.status } : {})
  };

  const vehicles = await prisma.vehicle.findMany({
    where: vehicleWhere,
    include: { assignedDriver: { select: { id: true, name: true } } },
    orderBy: { licensePlate: "asc" }
  });

  const vehicleIds = vehicles.map((vehicle) => vehicle.id);
  const vehicleFilter = query.vehicleId
    ? { vehicleId: query.vehicleId }
    : { vehicleId: { in: vehicleIds } };
  const expenseVehicleFilter = query.vehicleId
    ? { vehicleId: query.vehicleId }
    : vehicleIds.length
      ? { OR: [{ vehicleId: { in: vehicleIds } }, { vehicleId: null }] }
      : { vehicleId: null };

  const [trips, plannedRoutes, fuelEntries, maintenanceRecords, expenses] = await Promise.all([
    prisma.trip.findMany({
      where: {
        organizationId,
        startedAt: { gte: start, lte: end },
        ...vehicleFilter
      },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: { startedAt: "asc" }
    }),
    prisma.plannedRoute.findMany({
      where: {
        organizationId,
        plannedDate: { gte: start, lte: end },
        ...vehicleFilter
      },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: { plannedDate: "asc" }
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
    prisma.expense.findMany({
      where: {
        organizationId,
        expenseDate: { gte: start, lte: end },
        ...(category ? { category } : {}),
        ...expenseVehicleFilter
      },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: { expenseDate: "desc" }
    })
  ]);

  const allExpenseEvents = buildExpenseEvents({ fuelEntries, maintenanceRecords, expenses });
  const expenseEvents = category
    ? allExpenseEvents.filter((event) => event.category === category)
    : allExpenseEvents;
  const totalsByCategory = categoryTotals(expenseEvents);
  const totalFleetCost = sum(expenseEvents, (event) => event.amount);
  const totalDistanceKm = sum(trips, (trip) => trip.distanceKm);
  const totalRevenue =
    sum(trips, revenueValue) +
    sum(plannedRoutes, revenueValue);

  const rows = vehicles.map((vehicle) => {
    const vehicleTrips = trips.filter((trip) => trip.vehicleId === vehicle.id);
    const vehicleRoutes = plannedRoutes.filter((route) => route.vehicleId === vehicle.id);
    const vehicleEvents = expenseEvents.filter((event) => event.vehicleId === vehicle.id);
    const fuelExpense = sum(vehicleEvents.filter((event) => event.category === "FUEL"), (event) => event.amount);
    const maintenanceExpense = sum(
      vehicleEvents.filter((event) => event.category === "MAINTENANCE"),
      (event) => event.amount
    );
    const otherExpense = sum(
      vehicleEvents.filter((event) => !["FUEL", "MAINTENANCE"].includes(event.category)),
      (event) => event.amount
    );
    const totalExpense = fuelExpense + maintenanceExpense + otherExpense;
    const distanceKm = sum(vehicleTrips, (trip) => trip.distanceKm);
    const revenue = sum(vehicleTrips, revenueValue) + sum(vehicleRoutes, revenueValue);
    const tripsCompleted = vehicleTrips.length;

    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      licensePlate: vehicle.licensePlate,
      status: vehicle.status,
      driverName: vehicle.assignedDriver?.name || "Unassigned",
      fuelExpense: rounded(fuelExpense),
      maintenanceExpense: rounded(maintenanceExpense),
      otherExpense: rounded(otherExpense),
      totalExpense: rounded(totalExpense),
      distanceKm: rounded(distanceKm),
      tripsCompleted,
      costPerKm: distanceKm ? rounded(totalExpense / distanceKm) : 0,
      costPerTrip: tripsCompleted ? rounded(totalExpense / tripsCompleted) : 0,
      revenue: rounded(revenue),
      profit: rounded(revenue - totalExpense),
      maintenanceSharePercent: totalExpense ? rounded((maintenanceExpense / totalExpense) * 100, 1) : 0,
      fuelSharePercent: totalExpense ? rounded((fuelExpense / totalExpense) * 100, 1) : 0,
      financialStatus: revenue - totalExpense >= 0 ? "PROFITABLE" : "LOSS"
    };
  });

  return {
    period: { start, end },
    vehicles,
    trips,
    plannedRoutes,
    fuelEntries,
    maintenanceRecords,
    expenses,
    expenseEvents,
    totalsByCategory,
    rows,
    totals: {
      totalFleetCost: rounded(totalFleetCost),
      totalDistanceKm: rounded(totalDistanceKm),
      totalRevenue: rounded(totalRevenue),
      profit: rounded(totalRevenue - totalFleetCost),
      fuelCost: rounded(totalsByCategory.find((row) => row.category === "FUEL")?.amount || 0),
      maintenanceCost: rounded(totalsByCategory.find((row) => row.category === "MAINTENANCE")?.amount || 0)
    }
  };
}

function buildFinancialOverview(current, previous, utilization) {
  const totalFleetCost = current.totals.totalFleetCost;
  const totalDistanceKm = current.totals.totalDistanceKm;
  const averageCostPerVehicle = current.rows.length ? totalFleetCost / current.rows.length : 0;
  const averageCostPerKm = totalDistanceKm ? totalFleetCost / totalDistanceKm : 0;
  const previousCost = previous.totals.totalFleetCost;
  const previousFuel = previous.totals.fuelCost;
  const largestCategory = current.totalsByCategory[0] || null;
  const averageVehicleCost = current.rows.length
    ? sum(current.rows, (row) => row.totalExpense) / current.rows.length
    : 0;
  const utilizationByVehicle = new Map((utilization?.rows || []).map((row) => [row.vehicleId, row]));
  const averageUtilization = utilization?.metrics?.averageFleetUtilization || 0;

  const rows = current.rows
    .map((row) => {
      const utilizationRow = utilizationByVehicle.get(row.vehicleId);
      const utilizationRate = utilizationRow?.utilizationRate || 0;
      const highCostLowUtilization =
        row.totalExpense > averageVehicleCost && utilizationRate < averageUtilization;

      return {
        ...row,
        utilizationRate,
        highCostLowUtilization,
        costEfficiencyIndex:
          row.costPerKm && averageCostPerKm ? rounded((averageCostPerKm / row.costPerKm) * 100, 1) : 0
      };
    })
    .sort((first, second) => second.totalExpense - first.totalExpense);

  const mostExpensiveVehicle = rows[0] || null;
  const mostCostEfficientVehicle = [...rows]
    .filter((row) => row.distanceKm > 0 && row.costPerKm > 0)
    .sort((first, second) => first.costPerKm - second.costPerKm)[0] || null;
  const highCostAlerts = rows
    .filter(
      (row) =>
        row.highCostLowUtilization ||
        row.maintenanceSharePercent > 35 ||
        (averageCostPerKm && row.costPerKm > averageCostPerKm * 1.4)
    )
    .slice(0, 6);

  const metrics = {
    totalFleetCost: rounded(totalFleetCost),
    fuelCost: current.totals.fuelCost,
    maintenanceCost: current.totals.maintenanceCost,
    otherCost: rounded(totalFleetCost - current.totals.fuelCost - current.totals.maintenanceCost),
    averageCostPerVehicle: rounded(averageCostPerVehicle),
    averageCostPerKm: rounded(averageCostPerKm),
    averageCostPerTrip: current.trips.length ? rounded(totalFleetCost / current.trips.length) : 0,
    mostExpensiveVehicle,
    mostCostEfficientVehicle,
    largestCostCategory: largestCategory,
    totalRevenue: current.totals.totalRevenue,
    profit: current.totals.profit,
    expenseChangePercent: previousCost ? rounded(((totalFleetCost - previousCost) / previousCost) * 100, 1) : 0,
    fuelChangePercent: previousFuel ? rounded(((current.totals.fuelCost - previousFuel) / previousFuel) * 100, 1) : 0,
    highCostLowUtilizationCount: rows.filter((row) => row.highCostLowUtilization).length
  };

  return {
    period: current.period,
    formula: {
      costPerKm: "Cost per km = total expenses / distance traveled",
      costPerTrip: "Cost per trip = total expenses / completed trips",
      profit: "Profit = optional revenue - total expenses"
    },
    metrics,
    vehicleRows: rows,
    categoryRows: current.totalsByCategory,
    expenseRows: current.expenseEvents,
    highCostAlerts,
    insights: buildFinancialInsights(rows, metrics),
    charts: {
      expensesByCategory: current.totalsByCategory,
      costTrend: groupedTrend(current.expenseEvents, (event) => event.expenseDate, (event) => event.amount, "cost"),
      costPerVehicle: rows.map((row) => ({ name: row.licensePlate, totalExpense: row.totalExpense })),
      costPerKmByVehicle: rows.map((row) => ({ name: row.licensePlate, costPerKm: row.costPerKm })),
      revenueVsCost: rows.map((row) => ({
        name: row.licensePlate,
        revenue: row.revenue,
        totalExpense: row.totalExpense,
        profit: row.profit
      })),
      fuelVsMaintenance: rows.map((row) => ({
        name: row.licensePlate,
        fuelExpense: row.fuelExpense,
        maintenanceExpense: row.maintenanceExpense,
        otherExpense: row.otherExpense
      })),
      revenueTrend: groupedTrend(
        [...current.trips, ...current.plannedRoutes],
        (record) => record.startedAt || record.plannedDate,
        revenueValue,
        "revenue"
      )
    }
  };
}

function buildFinancialInsights(rows, metrics) {
  const insights = [];
  const maintenanceOutlier = [...rows]
    .filter((row) => row.maintenanceSharePercent > 35 && row.maintenanceExpense > 0)
    .sort((first, second) => second.maintenanceSharePercent - first.maintenanceSharePercent)[0];
  const highCostPerKm = [...rows]
    .filter((row) => metrics.averageCostPerKm && row.costPerKm > metrics.averageCostPerKm * 1.4)
    .sort((first, second) => second.costPerKm - first.costPerKm)[0];
  const highCostLowUse = rows.find((row) => row.highCostLowUtilization);
  const lossVehicle = [...rows].filter((row) => row.profit < 0).sort((first, second) => first.profit - second.profit)[0];

  if (maintenanceOutlier) {
    insights.push(
      `${maintenanceOutlier.licensePlate} has maintenance costs above the fleet average and should be reviewed for preventive maintenance or replacement planning.`
    );
  }

  if (highCostPerKm) {
    insights.push(
      `${highCostPerKm.licensePlate} has a high cost per km compared with the fleet average, which may indicate low utilization or excessive operating cost.`
    );
  }

  if (highCostLowUse) {
    insights.push(
      `${highCostLowUse.licensePlate} combines high cost with low utilization, making it a candidate for reassignment or fleet right-sizing.`
    );
  }

  if (metrics.fuelChangePercent > 8) {
    insights.push(`Fuel expenses increased by ${metrics.fuelChangePercent}% compared with the previous period.`);
  }

  if (lossVehicle) {
    insights.push(`${lossVehicle.licensePlate} shows a negative estimated profit for the selected period.`);
  }

  if (!insights.length) {
    insights.push("Financial performance is balanced for the selected period, with no major cost outlier detected.");
  }

  return insights;
}

export async function loadFinancialAnalytics(organizationId, query = {}) {
  const period = getDateWindow(query, 30);
  const previous = previousWindow(period.start, period.end);
  const [currentData, previousData, utilization] = await Promise.all([
    loadFinancialWindow(organizationId, query, period),
    loadFinancialWindow(organizationId, query, previous),
    loadUtilizationAnalytics(organizationId, {
      ...query,
      startDate: period.start.toISOString(),
      endDate: period.end.toISOString()
    })
  ]);

  return buildFinancialOverview(currentData, previousData, utilization);
}

export async function loadVehicleFinancialDetail(organizationId, vehicleId, query = {}) {
  const overview = await loadFinancialAnalytics(organizationId, { ...query, vehicleId });
  const vehicle = overview.vehicleRows.find((row) => row.vehicleId === vehicleId);

  return {
    period: overview.period,
    formula: overview.formula,
    vehicle,
    categoryRows: overview.categoryRows,
    expenseRows: overview.expenseRows.filter((expense) => expense.vehicleId === vehicleId),
    charts: {
      costTrend: overview.charts.costTrend,
      fuelVsMaintenance: overview.charts.fuelVsMaintenance,
      revenueVsCost: overview.charts.revenueVsCost
    },
    insights: overview.insights
  };
}
