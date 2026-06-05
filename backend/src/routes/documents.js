import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { authorize, writeRoles } from "../middleware/roles.js";
import { validate } from "../middleware/validate.js";
import {
  createVehicleDocument,
  deleteVehicleDocument,
  documentTypes,
  getDocument,
  getDocumentOverview,
  listDocuments,
  updateVehicleDocument
} from "../services/documentService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendCreated } from "../utils/http.js";

const router = Router();

const documentSchema = z.object({
  vehicleId: z.string().min(1),
  documentType: z.enum(documentTypes),
  title: z.string().trim().min(2).max(160),
  documentNumber: z.string().trim().max(120).nullable().optional(),
  issueDate: z.string().datetime().nullable().optional(),
  expirationDate: z.string().datetime(),
  notes: z.string().trim().max(600).nullable().optional()
});

router.use(authenticate);

router.get(
  "/overview",
  asyncHandler(async (req, res) => {
    res.json({ data: await getDocumentOverview(req.user.organizationId, req.query) });
  })
);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ data: await listDocuments(req.user.organizationId, req.query) });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json({ data: await getDocument(req.user.organizationId, req.params.id) });
  })
);

router.post(
  "/",
  authorize(...writeRoles),
  validate(documentSchema),
  asyncHandler(async (req, res) => {
    const document = await createVehicleDocument(req.user.organizationId, req.validated);
    sendCreated(res, document);
  })
);

router.put(
  "/:id",
  authorize(...writeRoles),
  validate(documentSchema.partial()),
  asyncHandler(async (req, res) => {
    const document = await updateVehicleDocument(req.user.organizationId, req.params.id, req.validated);
    res.json({ data: document });
  })
);

router.delete(
  "/:id",
  authorize(...writeRoles),
  asyncHandler(async (req, res) => {
    await deleteVehicleDocument(req.user.organizationId, req.params.id);
    res.status(204).send();
  })
);

export default router;
