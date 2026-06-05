import { Router } from "express";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { ingestLocationTelemetry } from "../services/telemetryService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendCreated } from "../utils/http.js";

const router = Router();

const locationTelemetrySchema = z.object({
  deviceCode: z.string().trim().min(3),
  deviceToken: z.string().trim().min(12),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).max(260),
  heading: z.number().min(0).max(360).optional(),
  odometerKm: z.number().min(0).optional(),
  fuelLevelPercent: z.number().min(0).max(100).optional(),
  recordedAt: z.string().datetime().optional()
});

router.post(
  "/location",
  validate(locationTelemetrySchema),
  asyncHandler(async (req, res) => {
    const telemetry = await ingestLocationTelemetry(req.validated);
    sendCreated(res, telemetry);
  })
);

export default router;

