import bcrypt from "bcrypt";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate, signAccessToken } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, sendCreated } from "../utils/http.js";

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(72),
  organizationName: z.string().trim().min(2).max(140)
});

const loginSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1)
});

function authResponse(user) {
  return {
    token: signAccessToken(user),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      organization: user.organization
    }
  };
}

router.post(
  "/register",
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.user.findUnique({ where: { email: req.validated.email } });

    if (existing) {
      throw new ApiError(409, "An account already exists for that email address.");
    }

    const passwordHash = await bcrypt.hash(req.validated.password, 12);
    const user = await prisma.user.create({
      data: {
        name: req.validated.name,
        email: req.validated.email,
        passwordHash,
        role: "OWNER",
        organization: {
          create: {
            name: req.validated.organizationName,
            settings: { create: { gpsRetentionDays: 90 } }
          }
        }
      },
      include: {
        organization: { select: { id: true, name: true } }
      }
    });

    return sendCreated(res, authResponse(user));
  })
);

router.post(
  "/login",
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { email: req.validated.email },
      include: { organization: { select: { id: true, name: true } } }
    });

    const passwordMatches = user
      ? await bcrypt.compare(req.validated.password, user.passwordHash)
      : false;

    if (!user || !passwordMatches) {
      throw new ApiError(401, "Email or password is incorrect.");
    }

    res.json({ data: authResponse(user) });
  })
);

router.get("/me", authenticate, (req, res) => {
  res.json({ data: req.user });
});

export default router;

