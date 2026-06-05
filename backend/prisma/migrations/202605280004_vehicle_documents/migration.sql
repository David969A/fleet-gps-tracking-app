-- AlterEnum
ALTER TYPE "AlertType" ADD VALUE 'DOCUMENT_EXPIRING';
ALTER TYPE "AlertType" ADD VALUE 'DOCUMENT_EXPIRED';

-- CreateEnum
CREATE TYPE "VehicleDocumentType" AS ENUM ('INSURANCE', 'TECHNICAL_INSPECTION', 'REGISTRATION', 'ROAD_TAX', 'LEASING_CONTRACT', 'WARRANTY', 'OTHER');

-- CreateEnum
CREATE TYPE "VehicleDocumentStatus" AS ENUM ('ACTIVE', 'EXPIRING_SOON', 'EXPIRED');

-- CreateTable
CREATE TABLE "VehicleDocument" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "documentType" "VehicleDocumentType" NOT NULL,
    "title" TEXT NOT NULL,
    "documentNumber" TEXT,
    "issueDate" TIMESTAMP(3),
    "expirationDate" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "status" "VehicleDocumentStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VehicleDocument_organizationId_expirationDate_idx" ON "VehicleDocument"("organizationId", "expirationDate");

-- CreateIndex
CREATE INDEX "VehicleDocument_organizationId_status_idx" ON "VehicleDocument"("organizationId", "status");

-- CreateIndex
CREATE INDEX "VehicleDocument_vehicleId_expirationDate_idx" ON "VehicleDocument"("vehicleId", "expirationDate");

-- AddForeignKey
ALTER TABLE "VehicleDocument" ADD CONSTRAINT "VehicleDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleDocument" ADD CONSTRAINT "VehicleDocument_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
