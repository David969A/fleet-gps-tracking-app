import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { getDocumentDashboard } from "../services/documentService.js";
import { getDispatchDashboard } from "../services/dispatchService.js";
import { loadFinancialAnalytics } from "../services/financialService.js";
import { authenticate } from "../middleware/auth.js";
import { loadFleetAnalytics } from "../services/reportService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get(
  "/summary",
  authenticate,
  asyncHandler(async (req, res) => {
    const analytics = await loadFleetAnalytics(req.user.organizationId, req.query);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const now = new Date();
    const [openAlerts, openAlertCount, upcomingMaintenance, recentTrips, dispatch, financial, documents] = await Promise.all([
      prisma.alert.findMany({
        where: { organizationId: req.user.organizationId, acknowledged: false },
        include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
        orderBy: { createdAt: "desc" },
        take: 6
      }),
      prisma.alert.count({
        where: { organizationId: req.user.organizationId, acknowledged: false }
      }),
      prisma.maintenanceRecord.findMany({
        where: {
          organizationId: req.user.organizationId,
          completed: false
        },
        include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
        orderBy: { dueDate: "asc" },
        take: 6
      }),
      prisma.trip.findMany({
        where: { organizationId: req.user.organizationId },
        include: {
          vehicle: { select: { id: true, name: true, licensePlate: true } },
          driver: { select: { id: true, name: true } }
        },
        orderBy: { endedAt: "desc" },
        take: 6
      }),
      getDispatchDashboard(req.user.organizationId),
      loadFinancialAnalytics(req.user.organizationId, {
        startDate: monthStart.toISOString(),
        endDate: now.toISOString()
      }),
      getDocumentDashboard(req.user.organizationId)
    ]);

    const vehicles = analytics.vehicles;
    const movingVehicles = vehicles.filter((vehicle) => vehicle.status === "MOVING");
    const abnormalVehicles = vehicles
      .filter((vehicle) => ["OFFLINE", "MAINTENANCE"].includes(vehicle.status))
      .slice(0, 6);

    res.json({
      data: {
        kpis: {
          totalVehicles: vehicles.length,
          activeVehicles: vehicles.filter((vehicle) => vehicle.status !== "OFFLINE").length,
          movingVehicles: movingVehicles.length,
          offlineVehicles: vehicles.filter((vehicle) => vehicle.status === "OFFLINE").length,
          openAlerts: openAlertCount,
          totalDistanceKm: analytics.metrics.totalDistanceKm,
          totalFuelCost: analytics.metrics.totalFuelCost,
          totalMaintenanceCost: analytics.metrics.totalMaintenanceCost
        },
        economicKpis: {
          estimatedCostPerKm: analytics.metrics.averageCostPerKm,
          fuelCostTrend: analytics.charts.fuelCostTrend,
          maintenanceExpenses: analytics.metrics.totalMaintenanceCost,
          mostExpensiveVehicle: analytics.metrics.mostExpensiveVehicle
        },
        charts: analytics.charts,
        recentAlerts: openAlerts,
        upcomingMaintenance,
        recentTrips,
        abnormalVehicles,
        dispatch,
        financial: {
          totalFleetCost: financial.metrics.totalFleetCost,
          costPerKm: financial.metrics.averageCostPerKm,
          expenseChangePercent: financial.metrics.expenseChangePercent,
          topCostliestVehicles: financial.vehicleRows.slice(0, 3),
          largestCostCategory: financial.metrics.largestCostCategory
        },
        documents
      }
    });
  })
);

export default router;
