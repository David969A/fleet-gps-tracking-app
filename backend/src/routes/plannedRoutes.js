import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import {
  addStop,
  assignRoute,
  completeRoute,
  createRoute,
  removeStop,
  reorderStops,
  routeIncludeDefinition,
  startRoute,
  updateRoute,
  updateStopStatus
} from "../services/dispatchService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, sendCreated } from "../utils/http.js";

const router = Router();

const routeSchema = z.object({
  title: z.string().trim().min(2).max(140),
  vehicleId: z.string().min(1),
  driverId: z.string().nullable().optional(),
  plannedDate: z.string().datetime(),
  status: z.enum(["DRAFT", "ASSIGNED", "ACTIVE", "COMPLETED"]).optional(),
  jobIds: z.array(z.string().min(1)).optional(),
  optimize: z.boolean().optional()
});

const routeUpdateSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  vehicleId: z.string().min(1).optional(),
  driverId: z.string().nullable().optional(),
  plannedDate: z.string().datetime().optional(),
  status: z.enum(["DRAFT", "ASSIGNED", "ACTIVE", "COMPLETED"]).optional(),
  estimatedDistanceKm: z.number().min(0).optional(),
  estimatedDurationMinutes: z.number().int().min(0).optional(),
  actualDistanceKm: z.number().min(0).nullable().optional(),
  actualDurationMinutes: z.number().int().min(0).nullable().optional()
});

const stopSchema = z
  .object({
    dispatchJobId: z.string().min(1).optional(),
    stopOrder: z.number().int().positive().optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    address: z.string().trim().min(3).max(240).optional(),
    expectedArrivalTime: z.string().datetime().nullable().optional()
  })
  .refine((value) => value.dispatchJobId || (value.latitude !== undefined && value.longitude !== undefined && value.address), {
    message: "Provide either dispatchJobId or latitude, longitude and address."
  });

const reorderSchema = z.object({
  stopIds: z.array(z.string().min(1)).min(1)
});

const assignSchema = z.object({
  vehicleId: z.string().min(1),
  driverId: z.string().nullable().optional()
});

const completeSchema = z.object({
  actualDistanceKm: z.number().min(0).optional(),
  actualDurationMinutes: z.number().int().min(0).optional()
});

const stopStatusSchema = z.object({
  status: z.enum(["PENDING", "ARRIVED", "COMPLETED", "SKIPPED"])
});

function routeWhere(organizationId, query) {
  const where = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
    ...(query.driverId ? { driverId: query.driverId } : {})
  };

  if (query.date) {
    const start = new Date(`${query.date}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    where.plannedDate = { gte: start, lt: end };
  }

  return where;
}

async function findRoute(organizationId, id) {
  const route = await prisma.plannedRoute.findFirst({
    where: { id, organizationId },
    include: routeIncludeDefinition()
  });

  if (!route) {
    throw new ApiError(404, "Planned route was not found.");
  }

  return route;
}

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const routes = await prisma.plannedRoute.findMany({
      where: routeWhere(req.user.organizationId, req.query),
      include: routeIncludeDefinition(),
      orderBy: [{ plannedDate: "asc" }, { createdAt: "desc" }]
    });

    res.json({ data: routes });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json({ data: await findRoute(req.user.organizationId, req.params.id) });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(routeSchema),
  asyncHandler(async (req, res) => {
    const route = await createRoute(req.user.organizationId, req.validated);
    sendCreated(res, route);
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(routeUpdateSchema),
  asyncHandler(async (req, res) => {
    const route = await updateRoute(req.user.organizationId, req.params.id, req.validated);
    res.json({ data: route });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findRoute(req.user.organizationId, req.params.id);
    await prisma.plannedRoute.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

router.post(
  "/:id/stops",
  authorize(...writeRoles),
  validate(stopSchema),
  asyncHandler(async (req, res) => {
    const route = await addStop(req.user.organizationId, req.params.id, req.validated);
    sendCreated(res, route);
  })
);

router.put(
  "/:id/stops/reorder",
  authorize(...writeRoles),
  validate(reorderSchema),
  asyncHandler(async (req, res) => {
    const route = await reorderStops(req.user.organizationId, req.params.id, req.validated.stopIds);
    res.json({ data: route });
  })
);

router.put(
  "/:id/stops/:stopId",
  authorize(...writeRoles),
  validate(stopStatusSchema),
  asyncHandler(async (req, res) => {
    const route = await updateStopStatus(req.user.organizationId, req.params.id, req.params.stopId, req.validated.status);
    res.json({ data: route });
  })
);

router.delete(
  "/:id/stops/:stopId",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    const route = await removeStop(req.user.organizationId, req.params.id, req.params.stopId);
    res.json({ data: route });
  })
);

router.put(
  "/:id/assign",
  authorize(...writeRoles),
  validate(assignSchema),
  asyncHandler(async (req, res) => {
    const route = await assignRoute(req.user.organizationId, req.params.id, req.validated);
    res.json({ data: route });
  })
);

router.put(
  "/:id/start",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    const route = await startRoute(req.user.organizationId, req.params.id);
    res.json({ data: route });
  })
);

router.put(
  "/:id/complete",
  authorize(...writeRoles),
  validate(completeSchema),
  asyncHandler(async (req, res) => {
    const route = await completeRoute(req.user.organizationId, req.params.id, req.validated);
    res.json({ data: route });
  })
);

export default router;
