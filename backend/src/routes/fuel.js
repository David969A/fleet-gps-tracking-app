import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, sendCreated } from "../utils/http.js";

const router = Router();

const fuelSchema = z.object({
  vehicleId: z.string().min(1),
  entryDate: z.string().datetime(),
  liters: z.number().positive().max(1000),
  pricePerLiter: z.number().positive().max(1000),
  totalCost: z.number().positive().max(1000000).optional(),
  odometerKm: z.number().min(0).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional()
});

function fuelData(input) {
  return {
    ...input,
    entryDate: new Date(input.entryDate),
    totalCost: input.totalCost ?? Number((input.liters * input.pricePerLiter).toFixed(2))
  };
}

async function ensureVehicle(organizationId, vehicleId) {
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });

  if (!vehicle) {
    throw new ApiError(400, "Fuel entry vehicle does not belong to this organization.");
  }
}

async function findFuelEntry(organizationId, id) {
  const entry = await prisma.fuelEntry.findFirst({ where: { id, organizationId } });

  if (!entry) {
    throw new ApiError(404, "Fuel entry was not found.");
  }
}

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const entries = await prisma.fuelEntry.findMany({
      where: {
        organizationId: req.user.organizationId,
        ...(req.query.vehicleId ? { vehicleId: req.query.vehicleId } : {})
      },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: { entryDate: "desc" }
    });

    res.json({ data: entries });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(fuelSchema),
  asyncHandler(async (req, res) => {
    await ensureVehicle(req.user.organizationId, req.validated.vehicleId);
    const entry = await prisma.fuelEntry.create({
      data: {
        organizationId: req.user.organizationId,
        ...fuelData(req.validated)
      }
    });

    sendCreated(res, entry);
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(fuelSchema.partial()),
  asyncHandler(async (req, res) => {
    await findFuelEntry(req.user.organizationId, req.params.id);

    if (req.validated.vehicleId) {
      await ensureVehicle(req.user.organizationId, req.validated.vehicleId);
    }

    const current = await prisma.fuelEntry.findUnique({ where: { id: req.params.id } });
    const merged = { ...current, ...req.validated };
    const entry = await prisma.fuelEntry.update({
      where: { id: req.params.id },
      data: fuelData({
        vehicleId: merged.vehicleId,
        entryDate: new Date(merged.entryDate).toISOString(),
        liters: merged.liters,
        pricePerLiter: merged.pricePerLiter,
        totalCost: req.validated.totalCost,
        odometerKm: merged.odometerKm,
        notes: merged.notes
      })
    });

    res.json({ data: entry });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findFuelEntry(req.user.organizationId, req.params.id);
    await prisma.fuelEntry.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;

