import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, sendCreated } from "../utils/http.js";

const router = Router();

const geofenceSchema = z.object({
  name: z.string().trim().min(2).max(100),
  centerLatitude: z.number().min(-90).max(90),
  centerLongitude: z.number().min(-180).max(180),
  radiusMeters: z.number().min(30).max(50000),
  description: z.string().trim().max(280).nullable().optional()
});

async function findGeofence(organizationId, id) {
  const geofence = await prisma.geofence.findFirst({ where: { id, organizationId } });

  if (!geofence) {
    throw new ApiError(404, "Geofence was not found.");
  }
}

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const geofences = await prisma.geofence.findMany({
      where: { organizationId: req.user.organizationId },
      orderBy: { name: "asc" }
    });

    res.json({ data: geofences });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(geofenceSchema),
  asyncHandler(async (req, res) => {
    const geofence = await prisma.geofence.create({
      data: { organizationId: req.user.organizationId, ...req.validated }
    });

    sendCreated(res, geofence);
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(geofenceSchema.partial()),
  asyncHandler(async (req, res) => {
    await findGeofence(req.user.organizationId, req.params.id);
    const geofence = await prisma.geofence.update({
      where: { id: req.params.id },
      data: req.validated
    });

    res.json({ data: geofence });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findGeofence(req.user.organizationId, req.params.id);
    await prisma.geofence.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;

