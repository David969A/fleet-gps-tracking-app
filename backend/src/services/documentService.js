import { prisma } from "../lib/prisma.js";
import { ApiError } from "../utils/http.js";

export const documentTypes = [
  "INSURANCE",
  "TECHNICAL_INSPECTION",
  "REGISTRATION",
  "ROAD_TAX",
  "LEASING_CONTRACT",
  "WARRANTY",
  "OTHER"
];

export const documentStatuses = ["ACTIVE", "EXPIRING_SOON", "EXPIRED"];

const expirationWarningDays = 30;

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function rounded(value, digits = 2) {
  return Number((value || 0).toFixed(digits));
}

function label(value) {
  return String(value || "")
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function daysUntilExpiration(expirationDate) {
  const today = startOfToday();
  const expiry = new Date(expirationDate);
  expiry.setHours(0, 0, 0, 0);
  return Math.ceil((expiry.getTime() - today.getTime()) / 86400000);
}

export function calculateDocumentStatus(expirationDate, thresholdDays = expirationWarningDays) {
  const days = daysUntilExpiration(expirationDate);

  if (days < 0) {
    return "EXPIRED";
  }

  if (days <= thresholdDays) {
    return "EXPIRING_SOON";
  }

  return "ACTIVE";
}

function includeVehicle() {
  return {
    vehicle: { select: { id: true, name: true, licensePlate: true, status: true } }
  };
}

function withComputedFields(document) {
  if (!document) {
    return document;
  }

  return {
    ...document,
    daysUntilExpiration: daysUntilExpiration(document.expirationDate)
  };
}

function dateRangeFilter(query) {
  const filter = {};

  if (query.startDate) {
    filter.gte = new Date(query.startDate);
  }

  if (query.endDate) {
    filter.lte = new Date(query.endDate);
  }

  return Object.keys(filter).length ? { expirationDate: filter } : {};
}

async function ensureVehicle(organizationId, vehicleId) {
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });

  if (!vehicle) {
    throw new ApiError(400, "Vehicle does not belong to this organization.");
  }

  return vehicle;
}

async function findDocument(organizationId, id) {
  const document = await prisma.vehicleDocument.findFirst({
    where: { id, organizationId },
    include: includeVehicle()
  });

  if (!document) {
    throw new ApiError(404, "Vehicle document was not found.");
  }

  return document;
}

export async function refreshDocumentStatuses(organizationId) {
  const documents = await prisma.vehicleDocument.findMany({
    where: { organizationId },
    select: { id: true, expirationDate: true, status: true }
  });

  const updates = documents
    .map((document) => ({
      id: document.id,
      status: calculateDocumentStatus(document.expirationDate),
      currentStatus: document.status
    }))
    .filter((item) => item.status !== item.currentStatus);

  if (!updates.length) {
    return;
  }

  await prisma.$transaction(
    updates.map((item) =>
      prisma.vehicleDocument.update({
        where: { id: item.id },
        data: { status: item.status }
      })
    )
  );
}

async function createDocumentAlert(document) {
  if (!["EXPIRING_SOON", "EXPIRED"].includes(document.status)) {
    return;
  }

  const days = daysUntilExpiration(document.expirationDate);
  const type = document.status === "EXPIRED" ? "DOCUMENT_EXPIRED" : "DOCUMENT_EXPIRING";
  const severity = document.status === "EXPIRED" ? "CRITICAL" : "WARNING";
  const typeLabel = label(document.documentType);
  const plate = document.vehicle?.licensePlate || "vehicle";
  const message =
    document.status === "EXPIRED"
      ? `${typeLabel} for ${plate} is expired.`
      : `${typeLabel} for ${plate} expires in ${days} days.`;
  const today = startOfToday();

  const existing = await prisma.alert.findFirst({
    where: {
      organizationId: document.organizationId,
      vehicleId: document.vehicleId,
      type,
      message,
      createdAt: { gte: today }
    }
  });

  if (existing) {
    return;
  }

  await prisma.alert.create({
    data: {
      organizationId: document.organizationId,
      vehicleId: document.vehicleId,
      type,
      severity,
      message
    }
  });
}

export async function generateDocumentAlerts(organizationId, documents = null) {
  const rows =
    documents ||
    (await prisma.vehicleDocument.findMany({
      where: { organizationId, status: { in: ["EXPIRING_SOON", "EXPIRED"] } },
      include: includeVehicle()
    }));

  for (const document of rows) {
    await createDocumentAlert(document);
  }
}

export async function listDocuments(organizationId, query = {}) {
  await refreshDocumentStatuses(organizationId);
  const where = {
    organizationId,
    ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
    ...(documentTypes.includes(query.documentType) ? { documentType: query.documentType } : {}),
    ...(documentStatuses.includes(query.status) ? { status: query.status } : {}),
    ...dateRangeFilter(query)
  };

  const documents = await prisma.vehicleDocument.findMany({
    where,
    include: includeVehicle(),
    orderBy: [{ expirationDate: "asc" }, { title: "asc" }]
  });

  await generateDocumentAlerts(
    organizationId,
    documents.filter((document) => ["EXPIRING_SOON", "EXPIRED"].includes(document.status))
  );

  return documents.map(withComputedFields);
}

export async function getDocument(organizationId, id) {
  await refreshDocumentStatuses(organizationId);
  return withComputedFields(await findDocument(organizationId, id));
}

export async function createVehicleDocument(organizationId, input) {
  await ensureVehicle(organizationId, input.vehicleId);
  const status = calculateDocumentStatus(input.expirationDate);
  const document = await prisma.vehicleDocument.create({
    data: {
      organizationId,
      vehicleId: input.vehicleId,
      documentType: input.documentType,
      title: input.title,
      documentNumber: input.documentNumber || null,
      issueDate: input.issueDate ? new Date(input.issueDate) : null,
      expirationDate: new Date(input.expirationDate),
      notes: input.notes || null,
      status
    },
    include: includeVehicle()
  });

  await createDocumentAlert(document);
  return withComputedFields(document);
}

export async function updateVehicleDocument(organizationId, id, input) {
  const existing = await findDocument(organizationId, id);

  if (input.vehicleId !== undefined) {
    await ensureVehicle(organizationId, input.vehicleId);
  }

  const expirationDate = input.expirationDate ? new Date(input.expirationDate) : existing.expirationDate;
  const document = await prisma.vehicleDocument.update({
    where: { id },
    data: {
      ...input,
      ...(input.issueDate !== undefined ? { issueDate: input.issueDate ? new Date(input.issueDate) : null } : {}),
      ...(input.expirationDate !== undefined ? { expirationDate } : {}),
      ...(input.documentNumber !== undefined ? { documentNumber: input.documentNumber || null } : {}),
      ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
      status: calculateDocumentStatus(expirationDate)
    },
    include: includeVehicle()
  });

  await createDocumentAlert(document);
  return withComputedFields(document);
}

export async function deleteVehicleDocument(organizationId, id) {
  await findDocument(organizationId, id);
  await prisma.vehicleDocument.delete({ where: { id } });
}

export async function getDocumentOverview(organizationId, query = {}) {
  const documents = await listDocuments(organizationId, query);
  const activeDocuments = documents.filter((document) => document.status === "ACTIVE").length;
  const expiringSoon = documents.filter((document) => document.status === "EXPIRING_SOON").length;
  const expiredDocuments = documents.filter((document) => document.status === "EXPIRED").length;
  const issueVehicleIds = new Set(
    documents
      .filter((document) => ["EXPIRING_SOON", "EXPIRED"].includes(document.status))
      .map((document) => document.vehicleId)
  );
  const upcoming = documents
    .filter((document) => ["EXPIRING_SOON", "EXPIRED"].includes(document.status))
    .sort((first, second) => first.daysUntilExpiration - second.daysUntilExpiration)
    .slice(0, 8);

  const byType = Object.entries(
    documents.reduce((counts, document) => {
      counts[document.documentType] = (counts[document.documentType] || 0) + 1;
      return counts;
    }, {})
  ).map(([type, count]) => ({ type, count }));

  const statusDistribution = documentStatuses.map((status) => ({
    status,
    count: documents.filter((document) => document.status === status).length
  }));

  const complianceRows = Object.values(
    documents.reduce((rows, document) => {
      const vehicleId = document.vehicleId;
      rows[vehicleId] ||= {
        vehicleId,
        vehicleName: document.vehicle.name,
        licensePlate: document.vehicle.licensePlate,
        totalDocuments: 0,
        active: 0,
        expiringSoon: 0,
        expired: 0,
        complianceScore: 100
      };
      rows[vehicleId].totalDocuments += 1;
      if (document.status === "ACTIVE") rows[vehicleId].active += 1;
      if (document.status === "EXPIRING_SOON") rows[vehicleId].expiringSoon += 1;
      if (document.status === "EXPIRED") rows[vehicleId].expired += 1;
      return rows;
    }, {})
  ).map((row) => ({
    ...row,
    complianceScore: rounded(
      Math.max(0, 100 - row.expired * 35 - row.expiringSoon * 12),
      1
    )
  }));

  return {
    thresholdDays: expirationWarningDays,
    metrics: {
      totalDocuments: documents.length,
      activeDocuments,
      expiringSoon,
      expiredDocuments,
      vehiclesWithComplianceIssues: issueVehicleIds.size,
      complianceRate: documents.length ? rounded((activeDocuments / documents.length) * 100, 1) : 0
    },
    documents,
    upcoming,
    complianceRows,
    charts: {
      byType,
      statusDistribution
    }
  };
}

export async function getDocumentDashboard(organizationId) {
  const overview = await getDocumentOverview(organizationId);
  return {
    expiringSoon: overview.metrics.expiringSoon,
    expiredDocuments: overview.metrics.expiredDocuments,
    vehiclesWithComplianceIssues: overview.metrics.vehiclesWithComplianceIssues,
    upcoming: overview.upcoming.slice(0, 6)
  };
}
