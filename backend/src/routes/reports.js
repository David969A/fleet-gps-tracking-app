import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { getDocumentOverview } from "../services/documentService.js";
import { loadFinancialAnalytics } from "../services/financialService.js";
import { loadFleetAnalytics } from "../services/reportService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

router.use(authenticate);

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const [analytics, financial, compliance] = await Promise.all([
      loadFleetAnalytics(req.user.organizationId, req.query),
      loadFinancialAnalytics(req.user.organizationId, req.query),
      getDocumentOverview(req.user.organizationId, req.query)
    ]);

    res.json({
      data: {
        period: analytics.period,
        metrics: analytics.metrics,
        charts: analytics.charts,
        vehicleRows: analytics.vehicleRows,
        routeRows: analytics.dispatch.routeRows,
        utilization: analytics.utilization,
        financial: {
          metrics: financial.metrics,
          vehicleRows: financial.vehicleRows,
          categoryRows: financial.categoryRows,
          highCostAlerts: financial.highCostAlerts,
          insights: financial.insights,
          charts: {
            expensesByCategory: financial.charts.expensesByCategory,
            costTrend: financial.charts.costTrend,
            revenueVsCost: financial.charts.revenueVsCost
          }
        },
        compliance: {
          metrics: compliance.metrics,
          upcoming: compliance.upcoming,
          complianceRows: compliance.complianceRows,
          charts: compliance.charts
        }
      }
    });
  })
);

router.get(
  "/costs",
  asyncHandler(async (req, res) => {
    const analytics = await loadFleetAnalytics(req.user.organizationId, req.query);
    res.json({
      data: {
        period: analytics.period,
        rows: analytics.vehicleRows,
        fuelTrend: analytics.charts.fuelCostTrend,
        maintenanceTrend: analytics.charts.maintenanceCostTrend
      }
    });
  })
);

router.get(
  "/vehicles",
  asyncHandler(async (req, res) => {
    const analytics = await loadFleetAnalytics(req.user.organizationId, req.query);
    res.json({ data: analytics.vehicleRows });
  })
);

router.get(
  "/costs/export.csv",
  asyncHandler(async (req, res) => {
    const analytics = await loadFleetAnalytics(req.user.organizationId, req.query);
    const header = [
      "Vehicle",
      "License plate",
      "Distance km",
      "Trips",
      "Fuel cost",
      "Maintenance cost",
      "Operating cost",
      "Cost per km",
      "Alerts"
    ];
    const rows = analytics.vehicleRows.map((row) => [
      row.vehicleName,
      row.licensePlate,
      row.distanceKm,
      row.trips,
      row.fuelCost,
      row.maintenanceCost,
      row.operatingCost,
      row.costPerKm,
      row.alerts
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");

    res.header("Content-Type", "text/csv");
    res.attachment("fleet-operating-costs.csv");
    res.send(csv);
  })
);

export default router;
