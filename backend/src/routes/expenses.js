import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError, getDateWindow, sendCreated } from "../utils/http.js";
import { expenseCategories } from "../services/financialService.js";

const router = Router();

const expenseSchema = z.object({
  vehicleId: z.string().min(1).nullable().optional(),
  category: z.enum(expenseCategories),
  amount: z.number().positive().max(10000000),
  expenseDate: z.string().datetime(),
  description: z.string().trim().max(500).nullable().optional()
});

async function ensureVehicle(organizationId, vehicleId) {
  if (!vehicleId) {
    return null;
  }

  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });

  if (!vehicle) {
    throw new ApiError(400, "Vehicle does not belong to this organization.");
  }

  return vehicle;
}

async function findExpense(organizationId, id) {
  const expense = await prisma.expense.findFirst({
    where: { id, organizationId },
    include: { vehicle: { select: { id: true, name: true, licensePlate: true } } }
  });

  if (!expense) {
    throw new ApiError(404, "Expense was not found.");
  }

  return expense;
}

function expenseData(input) {
  return {
    ...input,
    ...(input.expenseDate !== undefined ? { expenseDate: new Date(input.expenseDate) } : {}),
    ...(input.description !== undefined ? { description: input.description || null } : {})
  };
}

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { start, end } = getDateWindow(req.query, 30);
    const category = expenseCategories.includes(req.query.category) ? req.query.category : undefined;
    const expenses = await prisma.expense.findMany({
      where: {
        organizationId: req.user.organizationId,
        expenseDate: { gte: start, lte: end },
        ...(req.query.vehicleId ? { vehicleId: req.query.vehicleId } : {}),
        ...(category ? { category } : {})
      },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } },
      orderBy: { expenseDate: "desc" }
    });

    res.json({ data: expenses });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(expenseSchema),
  asyncHandler(async (req, res) => {
    await ensureVehicle(req.user.organizationId, req.validated.vehicleId);
    const expense = await prisma.expense.create({
      data: {
        organizationId: req.user.organizationId,
        ...expenseData(req.validated)
      },
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } }
    });

    sendCreated(res, expense);
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(expenseSchema.partial()),
  asyncHandler(async (req, res) => {
    await findExpense(req.user.organizationId, req.params.id);
    await ensureVehicle(req.user.organizationId, req.validated.vehicleId);
    const expense = await prisma.expense.update({
      where: { id: req.params.id },
      data: expenseData(req.validated),
      include: { vehicle: { select: { id: true, name: true, licensePlate: true } } }
    });

    res.json({ data: expense });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await findExpense(req.user.organizationId, req.params.id);
    await prisma.expense.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;
