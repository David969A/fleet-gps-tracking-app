import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/http.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const alerts = await prisma.alert.findMany({
      where: {
        organizationId: req.user.organizationId,
        ...(req.query.type ? { type: req.query.type } : {}),
        ...(req.query.severity ? { severity: req.query.severity } : {}),
        ...(req.query.acknowledged !== undefined
          ? { acknowledged: req.query.acknowledged === "true" }
          : {})
      },
      include: {
        vehicle: { select: { id: true, name: true, licensePlate: true } },
        acknowledgedBy: { select: { id: true, name: true } }
      },
      orderBy: { createdAt: "desc" },
      take: 200
    });

    res.json({ data: alerts });
  })
);

router.put(
  "/:id/acknowledge",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    const alert = await prisma.alert.findFirst({
      where: { id: req.params.id, organizationId: req.user.organizationId }
    });

    if (!alert) {
      throw new ApiError(404, "Alert was not found.");
    }

    const updated = await prisma.alert.update({
      where: { id: alert.id },
      data: {
        acknowledged: true,
        acknowledgedAt: new Date(),
        acknowledgedById: req.user.id
      },
      include: {
        vehicle: { select: { id: true, name: true, licensePlate: true } },
        acknowledgedBy: { select: { id: true, name: true } }
      }
    });

    res.json({ data: updated });
  })
);

export default router;

