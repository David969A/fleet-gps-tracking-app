import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { loadUtilizationAnalytics, loadVehicleUtilization } from "../services/utilizationService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/http.js";

const router = Router();

router.use(authenticate);

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const analytics = await loadUtilizationAnalytics(req.user.organizationId, req.query);
    res.json({ data: analytics });
  })
);

router.get(
  "/vehicles",
  asyncHandler(async (req, res) => {
    const analytics = await loadUtilizationAnalytics(req.user.organizationId, req.query);
    res.json({
      data: {
        period: analytics.period,
        formula: analytics.formula,
        rows: analytics.rows,
        charts: analytics.charts
      }
    });
  })
);

router.get(
  "/vehicles/:id",
  asyncHandler(async (req, res) => {
    const detail = await loadVehicleUtilization(req.user.organizationId, req.params.id, req.query);

    if (!detail.vehicle) {
      throw new ApiError(404, "Vehicle utilization data was not found.");
    }

    res.json({ data: detail });
  })
);

export default router;
