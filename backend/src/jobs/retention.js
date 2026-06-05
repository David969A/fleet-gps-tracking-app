import { prisma } from "../lib/prisma.js";

const dayMs = 24 * 60 * 60 * 1000;

export async function purgeExpiredLocationPings(now = new Date()) {
  const organizations = await prisma.organization.findMany({
    select: {
      id: true,
      settings: { select: { gpsRetentionDays: true } }
    }
  });

  for (const organization of organizations) {
    const retentionDays = organization.settings?.gpsRetentionDays || 90;
    const cutoff = new Date(now.getTime() - retentionDays * dayMs);

    await prisma.locationPing.deleteMany({
      where: {
        organizationId: organization.id,
        recordedAt: { lt: cutoff }
      }
    });
  }
}

export async function flagOfflineDevices(now = new Date()) {
  const cutoff = new Date(now.getTime() - 3 * 60 * 1000);
  const devices = await prisma.trackerDevice.findMany({
    where: {
      status: "ONLINE",
      lastSeenAt: { lt: cutoff }
    },
    include: { vehicle: true }
  });

  for (const device of devices) {
    await prisma.$transaction([
      prisma.trackerDevice.update({
        where: { id: device.id },
        data: { status: "OFFLINE" }
      }),
      prisma.vehicle.update({
        where: { id: device.vehicleId },
        data: { status: device.vehicle.status === "MAINTENANCE" ? "MAINTENANCE" : "OFFLINE" }
      }),
      prisma.alert.create({
        data: {
          organizationId: device.organizationId,
          vehicleId: device.vehicleId,
          type: "DEVICE_OFFLINE",
          severity: "WARNING",
          message: `${device.vehicle.licensePlate} has not sent GPS telemetry for more than three minutes.`
        }
      })
    ]);
  }
}

