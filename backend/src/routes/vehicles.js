import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { refreshDocumentStatuses } from "../services/documentService.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, sendCreated } from "../utils/http.js";

const router = Router();

const vehicleSchema = z.object({
  name: z.string().trim().min(2).max(100),
  licensePlate: z.string().trim().min(2).max(24),
  brand: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(60),
  year: z.number().int().min(1980).max(2050),
  vehicleType: z.enum(["CAR", "VAN", "TRUCK", "SERVICE", "RENTAL"]),
  vin: z.string().trim().max(40).nullable().optional(),
  fuelType: z.enum(["DIESEL", "PETROL", "HYBRID", "ELECTRIC"]),
  averageConsumptionL100km: z.number().min(0).max(80),
  status: z.enum(["MOVING", "IDLE", "OFFLINE", "MAINTENANCE"]).optional()
});

async function findVehicle(organizationId, id) {
  const vehicle = await prisma.vehicle.findFirst({
    where: { id, organizationId }
  });

  if (!vehicle) {
    throw new ApiError(404, "Vehicle was not found.");
  }

  return vehicle;
}

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const search = req.query.search?.trim();
    const status = req.query.status;
    const vehicles = await prisma.vehicle.findMany({
      where: {
        organizationId: req.user.organizationId,
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { licensePlate: { contains: search, mode: "insensitive" } },
                { brand: { contains: search, mode: "insensitive" } }
              ]
            }
          : {})
      },
      include: {
        assignedDriver: { select: { id: true, name: true } },
        trackerDevice: { select: { id: true, deviceCode: true, status: true, lastSeenAt: true } }
      },
      orderBy: { name: "asc" }
    });

    res.json({ data: vehicles });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    await findVehicle(req.user.organizationId, req.params.id);
    await refreshDocumentStatuses(req.user.organizationId);
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: req.params.id },
      include: {
        assignedDriver: true,
        trackerDevice: true,
        locations: { orderBy: { recordedAt: "desc" }, take: 15 },
        trips: { orderBy: { startedAt: "desc" }, take: 8, include: { driver: true } },
        fuelEntries: { orderBy: { entryDate: "desc" }, take: 8 },
        maintenanceRecords: { orderBy: { dueDate: "asc" }, take: 8 },
        documents: { orderBy: { expirationDate: "asc" }, take: 10 },
        alerts: { orderBy: { createdAt: "desc" }, take: 8 }
      }
    });

    res.json({ data: vehicle });
  })
);

router.get(
  "/:id/locations",
  asyncHandler(async (req, res) => {
    await findVehicle(req.user.organizationId, req.params.id);
    const limit = Math.min(Number(req.query.limit || 120), 500);
    const locations = await prisma.locationPing.findMany({
      where: { vehicleId: req.params.id, organizationId: req.user.organizationId },
      orderBy: { recordedAt: "desc" },
      take: limit
    });

    res.json({ data: locations });
  })
);

router.get(
  "/:id/route-history",
  asyncHandler(async (req, res) => {
    await findVehicle(req.user.organizationId, req.params.id);
    const locations = await prisma.locationPing.findMany({
      where: { vehicleId: req.params.id, organizationId: req.user.organizationId },
      orderBy: { recordedAt: "desc" },
      take: Math.min(Number(req.query.limit || 80), 300)
    });

    res.json({ data: locations.reverse() });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(vehicleSchema),
  asyncHandler(async (req, res) => {
    const vehicle = await prisma.vehicle.create({
      data: {
        organizationId: req.user.organizationId,
        ...req.validated
      }
    });

    sendCreated(res, vehicle);
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(vehicleSchema.partial()),
  asyncHandler(async (req, res) => {
    await findVehicle(req.user.organizationId, req.params.id);
    const vehicle = await prisma.vehicle.update({
      where: { id: req.params.id },
      data: req.validated
    });

    res.json({ data: vehicle });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findVehicle(req.user.organizationId, req.params.id);
    await prisma.vehicle.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;
