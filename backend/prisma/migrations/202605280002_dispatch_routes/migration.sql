-- Dispatch and route planning enums
CREATE TYPE "DispatchPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

CREATE TYPE "DispatchJobStatus" AS ENUM ('PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELED');

CREATE TYPE "PlannedRouteStatus" AS ENUM ('DRAFT', 'ASSIGNED', 'ACTIVE', 'COMPLETED');

CREATE TYPE "PlannedRouteStopStatus" AS ENUM ('PENDING', 'ARRIVED', 'COMPLETED', 'SKIPPED');

-- CreateTable
CREATE TABLE "DispatchJob" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "address" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "scheduledDate" TIMESTAMP(3) NOT NULL,
    "scheduledTimeStart" TIMESTAMP(3),
    "scheduledTimeEnd" TIMESTAMP(3),
    "priority" "DispatchPriority" NOT NULL DEFAULT 'NORMAL',
    "status" "DispatchJobStatus" NOT NULL DEFAULT 'PENDING',
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DispatchJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlannedRoute" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "driverId" TEXT,
    "plannedDate" TIMESTAMP(3) NOT NULL,
    "status" "PlannedRouteStatus" NOT NULL DEFAULT 'DRAFT',
    "estimatedDistanceKm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "estimatedDurationMinutes" INTEGER NOT NULL DEFAULT 0,
    "actualDistanceKm" DOUBLE PRECISION,
    "actualDurationMinutes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlannedRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlannedRouteStop" (
    "id" TEXT NOT NULL,
    "plannedRouteId" TEXT NOT NULL,
    "dispatchJobId" TEXT,
    "stopOrder" INTEGER NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "address" TEXT NOT NULL,
    "expectedArrivalTime" TIMESTAMP(3),
    "actualArrivalTime" TIMESTAMP(3),
    "status" "PlannedRouteStopStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlannedRouteStop_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DispatchJob_organizationId_scheduledDate_idx" ON "DispatchJob"("organizationId", "scheduledDate");

-- CreateIndex
CREATE INDEX "DispatchJob_organizationId_status_priority_idx" ON "DispatchJob"("organizationId", "status", "priority");

-- CreateIndex
CREATE INDEX "PlannedRoute_organizationId_plannedDate_idx" ON "PlannedRoute"("organizationId", "plannedDate");

-- CreateIndex
CREATE INDEX "PlannedRoute_organizationId_status_idx" ON "PlannedRoute"("organizationId", "status");

-- CreateIndex
CREATE INDEX "PlannedRoute_vehicleId_status_idx" ON "PlannedRoute"("vehicleId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PlannedRouteStop_plannedRouteId_stopOrder_key" ON "PlannedRouteStop"("plannedRouteId", "stopOrder");

-- CreateIndex
CREATE INDEX "PlannedRouteStop_dispatchJobId_idx" ON "PlannedRouteStop"("dispatchJobId");

-- CreateIndex
CREATE INDEX "PlannedRouteStop_plannedRouteId_status_idx" ON "PlannedRouteStop"("plannedRouteId", "status");

-- AddForeignKey
ALTER TABLE "DispatchJob" ADD CONSTRAINT "DispatchJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannedRoute" ADD CONSTRAINT "PlannedRoute_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannedRoute" ADD CONSTRAINT "PlannedRoute_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannedRoute" ADD CONSTRAINT "PlannedRoute_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannedRouteStop" ADD CONSTRAINT "PlannedRouteStop_plannedRouteId_fkey" FOREIGN KEY ("plannedRouteId") REFERENCES "PlannedRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlannedRouteStop" ADD CONSTRAINT "PlannedRouteStop_dispatchJobId_fkey" FOREIGN KEY ("dispatchJobId") REFERENCES "DispatchJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;
