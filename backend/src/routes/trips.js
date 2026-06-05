import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, getDateWindow } from "../utils/http.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { start, end } = getDateWindow(req.query, 90);
    const trips = await prisma.trip.findMany({
      where: {
        organizationId: req.user.organizationId,
        startedAt: { gte: start, lte: end },
        ...(req.query.vehicleId ? { vehicleId: req.query.vehicleId } : {}),
        ...(req.query.driverId ? { driverId: req.query.driverId } : {})
      },
      include: {
        vehicle: { select: { id: true, name: true, licensePlate: true } },
        driver: { select: { id: true, name: true } }
      },
      orderBy: { startedAt: "desc" }
    });

    res.json({ data: trips });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const trip = await prisma.trip.findFirst({
      where: { id: req.params.id, organizationId: req.user.organizationId },
      include: {
        vehicle: { select: { id: true, name: true, licensePlate: true } },
        driver: { select: { id: true, name: true } }
      }
    });

    if (!trip) {
      throw new ApiError(404, "Trip was not found.");
    }

    res.json({ data: trip });
  })
);

export default router;

