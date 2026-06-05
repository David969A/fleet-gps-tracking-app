import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, sendCreated } from "../utils/http.js";

const router = Router();

const maintenanceSchema = z.object({
  vehicleId: z.string().min(1),
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(400).nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  dueOdometerKm: z.number().min(0).nullable().optional(),
  completed: z.boolean().optional(),
  completedAt: z.string().datetime().nullable().optional(),
  cost: z.number().min(0).max(1000000).optional(),
  provider: z.string().trim().max(140).nullable().optional(),
  notes: z.string().trim().max(400).nullable().optional()
});

function maintenanceData(input) {
  return {
    ...input,
    ...(input.dueDate !== undefined ? { dueDate: input.dueDate ? new Date(input.dueDate) : null } : {}),
    ...(input.completedAt !== undefined
      ? { completedAt: input.completedAt ? new Date(input.completedAt) : null }
      : {})
  };
}

async function ensureVehicle(organizationId, vehicleId) {
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });

  if (!vehicle) {
    throw new ApiError(400, "Maintenance vehicle does not belong to this organization.");
  }
}

async function findRecord(organizationId, id) {
  const record = await prisma.maintenanceRecord.findFirst({ where: { id, organizationId } });

  if (!record) {
    throw new ApiError(404, "Maintenance record was not found.");
  }

  return record;
}

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const records = await prisma.maintenanceRecord.findMany({
      where: {
        organizationId: req.user.organizationId,
        ...(req.query.vehicleId ? { vehicleId: req.query.vehicleId } : {}),
        ...(req.query.completed !== undefined
          ? { completed: req.query.completed === "true" }
          : {})
      },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: [{ completed: "asc" }, { dueDate: "asc" }]
    });

    res.json({ data: records });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(maintenanceSchema),
  asyncHandler(async (req, res) => {
    await ensureVehicle(req.user.organizationId, req.validated.vehicleId);
    const record = await prisma.maintenanceRecord.create({
      data: {
        organizationId: req.user.organizationId,
        ...maintenanceData(req.validated)
      }
    });

    sendCreated(res, record);
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(maintenanceSchema.partial()),
  asyncHandler(async (req, res) => {
    await findRecord(req.user.organizationId, req.params.id);

    if (req.validated.vehicleId) {
      await ensureVehicle(req.user.organizationId, req.validated.vehicleId);
    }

    const record = await prisma.maintenanceRecord.update({
      where: { id: req.params.id },
      data: maintenanceData(req.validated)
    });

    res.json({ data: record });
  })
);

router.put(
  "/:id/complete",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findRecord(req.user.organizationId, req.params.id);
    const record = await prisma.maintenanceRecord.update({
      where: { id: req.params.id },
      data: { completed: true, completedAt: new Date() }
    });

    res.json({ data: record });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findRecord(req.user.organizationId, req.params.id);
    await prisma.maintenanceRecord.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;

