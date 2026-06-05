import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { adminRoles, authorize } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

const settingsSchema = z.object({
  gpsRetentionDays: z.number().int().min(7).max(730)
});

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const settings = await prisma.organizationSettings.upsert({
      where: { organizationId: req.user.organizationId },
      update: {},
      create: { organizationId: req.user.organizationId, gpsRetentionDays: 90 }
    });

    res.json({
      data: {
        organization: req.user.organization,
        role: req.user.role,
        settings
      }
    });
  })
);

router.put(
  "/",
  authorize(...adminRoles),
  validate(settingsSchema),
  asyncHandler(async (req, res) => {
    const settings = await prisma.organizationSettings.upsert({
      where: { organizationId: req.user.organizationId },
      update: req.validated,
      create: { organizationId: req.user.organizationId, ...req.validated }
    });

    res.json({ data: settings });
  })
);

export default router;

