import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, sendCreated } from "../utils/http.js";

const router = Router();

const driverSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(5).max(40),
  email: z.string().trim().email().nullable().optional(),
  licenseNumber: z.string().trim().max(60).nullable().optional(),
  assignedVehicleId: z.string().nullable().optional(),
  active: z.boolean().optional(),
  notes: z.string().trim().max(400).nullable().optional()
});

async function ensureAssignedVehicleBelongsToOrganization(organizationId, vehicleId) {
  if (!vehicleId) {
    return;
  }

  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });

  if (!vehicle) {
    throw new ApiError(400, "Assigned vehicle does not belong to this organization.");
  }
}

async function findDriver(organizationId, id) {
  const driver = await prisma.driver.findFirst({ where: { id, organizationId } });

  if (!driver) {
    throw new ApiError(404, "Driver was not found.");
  }

  return driver;
}

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const search = req.query.search?.trim();
    const drivers = await prisma.driver.findMany({
      where: {
        organizationId: req.user.organizationId,
        ...(req.query.active ? { active: req.query.active === "true" } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { phone: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } }
              ]
            }
          : {})
      },
      include: { assignedVehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: { name: "asc" }
    });

    res.json({ data: drivers });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    await findDriver(req.user.organizationId, req.params.id);
    const driver = await prisma.driver.findUnique({
      where: { id: req.params.id },
      include: {
        assignedVehicle: true,
        trips: {
          include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
          orderBy: { startedAt: "desc" },
          take: 15
        }
      }
    });

    res.json({ data: driver });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(driverSchema),
  asyncHandler(async (req, res) => {
    await ensureAssignedVehicleBelongsToOrganization(
      req.user.organizationId,
      req.validated.assignedVehicleId
    );
    const driver = await prisma.driver.create({
      data: { organizationId: req.user.organizationId, ...req.validated }
    });

    sendCreated(res, driver);
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(driverSchema.partial()),
  asyncHandler(async (req, res) => {
    await findDriver(req.user.organizationId, req.params.id);
    await ensureAssignedVehicleBelongsToOrganization(
      req.user.organizationId,
      req.validated.assignedVehicleId
    );
    const driver = await prisma.driver.update({
      where: { id: req.params.id },
      data: req.validated
    });

    res.json({ data: driver });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findDriver(req.user.organizationId, req.params.id);
    await prisma.driver.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;

