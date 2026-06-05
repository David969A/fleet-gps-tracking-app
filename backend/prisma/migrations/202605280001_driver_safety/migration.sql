-- Extend existing alert types with a safety-oriented alert.
ALTER TYPE "AlertType" ADD VALUE 'HARSH_BRAKING';

-- Create behavior event enums.
CREATE TYPE "DriverBehaviorEventType" AS ENUM ('SPEEDING', 'HARSH_BRAKING', 'HARSH_ACCELERATION', 'EXCESSIVE_IDLE', 'HARSH_CORNERING');

CREATE TYPE "BehaviorSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateTable
CREATE TABLE "DriverBehaviorEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "driverId" TEXT,
    "vehicleId" TEXT NOT NULL,
    "eventType" "DriverBehaviorEventType" NOT NULL,
    "severity" "BehaviorSeverity" NOT NULL,
    "eventValue" DOUBLE PRECISION,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverBehaviorEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DriverSafetyScoreSnapshot" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "score" INTEGER NOT NULL,
    "speedingCount" INTEGER NOT NULL DEFAULT 0,
    "harshBrakingCount" INTEGER NOT NULL DEFAULT 0,
    "harshAccelerationCount" INTEGER NOT NULL DEFAULT 0,
    "idleMinutes" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverSafetyScoreSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DriverBehaviorEvent_organizationId_occurredAt_idx" ON "DriverBehaviorEvent"("organizationId", "occurredAt");

-- CreateIndex
CREATE INDEX "DriverBehaviorEvent_driverId_occurredAt_idx" ON "DriverBehaviorEvent"("driverId", "occurredAt");

-- CreateIndex
CREATE INDEX "DriverBehaviorEvent_vehicleId_occurredAt_idx" ON "DriverBehaviorEvent"("vehicleId", "occurredAt");

-- CreateIndex
CREATE INDEX "DriverBehaviorEvent_organizationId_eventType_severity_idx" ON "DriverBehaviorEvent"("organizationId", "eventType", "severity");

-- CreateIndex
CREATE INDEX "DriverSafetyScoreSnapshot_organizationId_periodStart_periodEnd_idx" ON "DriverSafetyScoreSnapshot"("organizationId", "periodStart", "periodEnd");

-- CreateIndex
CREATE INDEX "DriverSafetyScoreSnapshot_driverId_periodStart_idx" ON "DriverSafetyScoreSnapshot"("driverId", "periodStart");

-- AddForeignKey
ALTER TABLE "DriverBehaviorEvent" ADD CONSTRAINT "DriverBehaviorEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverBehaviorEvent" ADD CONSTRAINT "DriverBehaviorEvent_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverBehaviorEvent" ADD CONSTRAINT "DriverBehaviorEvent_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverSafetyScoreSnapshot" ADD CONSTRAINT "DriverSafetyScoreSnapshot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverSafetyScoreSnapshot" ADD CONSTRAINT "DriverSafetyScoreSnapshot_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;
