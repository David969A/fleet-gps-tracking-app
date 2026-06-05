import { PrismaClient } from "@prisma/client";

export const prisma = globalThis.__fleetPrisma || new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__fleetPrisma = prisma;
}

