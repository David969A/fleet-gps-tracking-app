import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import { completeJob, listJobs } from "../services/dispatchService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, sendCreated } from "../utils/http.js";

const router = Router();

const jobSchema = z.object({
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(600).nullable().optional(),
  customerName: z.string().trim().max(140).nullable().optional(),
  customerPhone: z.string().trim().max(60).nullable().optional(),
  address: z.string().trim().min(3).max(240),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  scheduledDate: z.string().datetime(),
  scheduledTimeStart: z.string().datetime().nullable().optional(),
  scheduledTimeEnd: z.string().datetime().nullable().optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
  status: z.enum(["PENDING", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "FAILED", "CANCELED"]).optional()
});

function jobData(input) {
  return {
    ...input,
    ...(input.scheduledDate !== undefined ? { scheduledDate: new Date(input.scheduledDate) } : {}),
    ...(input.scheduledTimeStart !== undefined
      ? { scheduledTimeStart: input.scheduledTimeStart ? new Date(input.scheduledTimeStart) : null }
      : {}),
    ...(input.scheduledTimeEnd !== undefined
      ? { scheduledTimeEnd: input.scheduledTimeEnd ? new Date(input.scheduledTimeEnd) : null }
      : {}),
    ...(input.status === "COMPLETED" ? { completedAt: new Date() } : {}),
    ...(input.status && input.status !== "COMPLETED" ? { completedAt: null } : {})
  };
}

async function findJob(organizationId, id) {
  const job = await prisma.dispatchJob.findFirst({
    where: { id, organizationId },
    include: { routeStops: { include: { plannedRoute: true }, orderBy: { stopOrder: "asc" } } }
  });

  if (!job) {
    throw new ApiError(404, "Dispatch job was not found.");
  }

  return job;
}

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const jobs = await listJobs(req.user.organizationId, req.query);
    res.json({ data: jobs });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json({ data: await findJob(req.user.organizationId, req.params.id) });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(jobSchema),
  asyncHandler(async (req, res) => {
    const job = await prisma.dispatchJob.create({
      data: {
        organizationId: req.user.organizationId,
        ...jobData(req.validated)
      }
    });

    sendCreated(res, job);
  })
);

router.put(
  "/:id/complete",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    const job = await completeJob(req.user.organizationId, req.params.id);
    res.json({ data: job });
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(jobSchema.partial()),
  asyncHandler(async (req, res) => {
    await findJob(req.user.organizationId, req.params.id);
    const job = await prisma.dispatchJob.update({
      where: { id: req.params.id },
      data: jobData(req.validated),
      include: { routeStops: { include: { plannedRoute: true }, orderBy: { stopOrder: "asc" } } }
    });

    res.json({ data: job });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findJob(req.user.organizationId, req.params.id);
    await prisma.dispatchJob.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;
