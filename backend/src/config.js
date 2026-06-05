import "dotenv/config";

const requiredInRuntime = ["DATABASE_URL", "JWT_SECRET"];

for (const key of requiredInRuntime) {
  if (!process.env[key]) {
    throw new Error(`${key} is required. Copy .env.example to .env or provide it through Docker.`);
  }
}

export const config = {
  env: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  autoStartSimulator: process.env.AUTO_START_SIMULATOR === "true"
};

