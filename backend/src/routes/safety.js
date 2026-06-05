import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import {
  getDriverSafetyDetail,
  getDriverSafetyRows,
  getSafetyEvents,
  getSafetyOverview,
  getVehicleSafetyDetail
} from "../services/safetyService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/http.js";

const router = Router();

router.use(authenticate);

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const overview = await getSafetyOverview(req.user.organizationId, req.query);
    res.json({ data: overview });
  })
);

router.get(
  "/drivers",
  asyncHandler(async (req, res) => {
    const result = await getDriverSafetyRows(req.user.organizationId, req.query);
    res.json({ data: { period: result.period, rows: result.rows } });
  })
);

router.get(
  "/drivers/:id",
  asyncHandler(async (req, res) => {
    const detail = await getDriverSafetyDetail(req.user.organizationId, req.params.id, req.query);

    if (!detail) {
      throw new ApiError(404, "Driver safety profile was not found.");
    }

    res.json({ data: detail });
  })
);

router.get(
  "/events",
  asyncHandler(async (req, res) => {
    const result = await getSafetyEvents(req.user.organizationId, req.query);
    res.json({ data: result });
  })
);

router.get(
  "/events/:id",
  asyncHandler(async (req, res) => {
    const event = await prisma.driverBehaviorEvent.findFirst({
      where: { id: req.params.id, organizationId: req.user.organizationId },
      include: {
        driver: { select: { id: true, name: true } },
        vehicle: { select: { id: true, name: true, licensePlate: true } }
      }
    });

    if (!event) {
      throw new ApiError(404, "Driver behavior event was not found.");
    }

    res.json({ data: event });
  })
);

router.get(
  "/vehicles/:id",
  asyncHandler(async (req, res) => {
    const detail = await getVehicleSafetyDetail(req.user.organizationId, req.params.id, req.query);

    if (!detail) {
      throw new ApiError(404, "Vehicle safety profile was not found.");
    }

    res.json({ data: detail });
  })
);

export default router;

