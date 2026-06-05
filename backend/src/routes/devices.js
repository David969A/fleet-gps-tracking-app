import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, sendCreated } from "../utils/http.js";

const router = Router();

const createSchema = z.object({
  vehicleId: z.string().min(1),
  deviceCode: z.string().trim().min(3).max(80),
  deviceToken: z.string().trim().min(12).max(180).optional(),
  label: z.string().trim().max(100).nullable().optional()
});

const updateSchema = createSchema.partial().extend({
  status: z.enum(["ONLINE", "OFFLINE"]).optional()
});

async function findOrganizationVehicle(organizationId, vehicleId) {
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });

  if (!vehicle) {
    throw new ApiError(400, "Device vehicle must belong to this organization.");
  }
}

async function findDevice(organizationId, id) {
  const device = await prisma.trackerDevice.findFirst({ where: { id, organizationId } });

  if (!device) {
    throw new ApiError(404, "Tracker device was not found.");
  }
}

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const devices = await prisma.trackerDevice.findMany({
      where: { organizationId: req.user.organizationId },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: { createdAt: "desc" }
    });

    res.json({ data: devices });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    await findOrganizationVehicle(req.user.organizationId, req.validated.vehicleId);
    const device = await prisma.trackerDevice.create({
      data: {
        organizationId: req.user.organizationId,
        ...req.validated,
        deviceToken: req.validated.deviceToken || crypto.randomBytes(24).toString("hex")
      }
    });

    sendCreated(res, device);
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(updateSchema),
  asyncHandler(async (req, res) => {
    await findDevice(req.user.organizationId, req.params.id);

    if (req.validated.vehicleId) {
      await findOrganizationVehicle(req.user.organizationId, req.validated.vehicleId);
    }

    const device = await prisma.trackerDevice.update({
      where: { id: req.params.id },
      data: req.validated
    });

    res.json({ data: device });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findDevice(req.user.organizationId, req.params.id);
    await prisma.trackerDevice.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;

