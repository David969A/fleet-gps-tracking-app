import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { loadFinancialAnalytics, loadVehicleFinancialDetail } from "../services/financialService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/http.js";

const router = Router();

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

router.use(authenticate);

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const analytics = await loadFinancialAnalytics(req.user.organizationId, req.query);
    res.json({ data: analytics });
  })
);

router.get(
  "/vehicles",
  asyncHandler(async (req, res) => {
    const analytics = await loadFinancialAnalytics(req.user.organizationId, req.query);
    res.json({ data: analytics.vehicleRows });
  })
);

router.get(
  "/vehicles/export.csv",
  asyncHandler(async (req, res) => {
    const analytics = await loadFinancialAnalytics(req.user.organizationId, req.query);
    const header = [
      "Vehicle",
      "License plate",
      "Fuel expense",
      "Maintenance expense",
      "Other expense",
      "Total expense",
      "Distance km",
      "Trips",
      "Cost per km",
      "Cost per trip",
      "Revenue",
      "Profit"
    ];
    const rows = analytics.vehicleRows.map((row) => [
      row.vehicleName,
      row.licensePlate,
      row.fuelExpense,
      row.maintenanceExpense,
      row.otherExpense,
      row.totalExpense,
      row.distanceKm,
      row.tripsCompleted,
      row.costPerKm,
      row.costPerTrip,
      row.revenue,
      row.profit
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");

    res.header("Content-Type", "text/csv");
    res.attachment("fleet-financial-summary.csv");
    res.send(csv);
  })
);

router.get(
  "/expenses/export.csv",
  asyncHandler(async (req, res) => {
    const analytics = await loadFinancialAnalytics(req.user.organizationId, req.query);
    const header = ["Date", "Vehicle", "Category", "Amount", "Description", "Source"];
    const rows = analytics.expenseRows.map((expense) => [
      expense.expenseDate,
      expense.vehicle?.licensePlate || "Fleet",
      expense.category,
      expense.amount,
      expense.description,
      expense.source
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");

    res.header("Content-Type", "text/csv");
    res.attachment("fleet-expenses.csv");
    res.send(csv);
  })
);

router.get(
  "/vehicles/:id",
  asyncHandler(async (req, res) => {
    const detail = await loadVehicleFinancialDetail(req.user.organizationId, req.params.id, req.query);

    if (!detail.vehicle) {
      throw new ApiError(404, "Vehicle financial data was not found.");
    }

    res.json({ data: detail });
  })
);

router.get(
  "/categories",
  asyncHandler(async (req, res) => {
    const analytics = await loadFinancialAnalytics(req.user.organizationId, req.query);
    res.json({ data: analytics.categoryRows });
  })
);

export default router;
