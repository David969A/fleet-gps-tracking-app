import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { config } from "./config.js";
import alertRoutes from "./routes/alerts.js";
import authRoutes from "./routes/auth.js";
import dashboardRoutes from "./routes/dashboard.js";
import deviceRoutes from "./routes/devices.js";
import documentRoutes from "./routes/documents.js";
import driverRoutes from "./routes/drivers.js";
import expenseRoutes from "./routes/expenses.js";
import financialRoutes from "./routes/financials.js";
import fuelRoutes from "./routes/fuel.js";
import geofenceRoutes from "./routes/geofences.js";
import jobRoutes from "./routes/jobs.js";
import maintenanceRoutes from "./routes/maintenance.js";
import plannedRouteRoutes from "./routes/plannedRoutes.js";
import reportRoutes from "./routes/reports.js";
import safetyRoutes from "./routes/safety.js";
import settingsRoutes from "./routes/settings.js";
import telemetryRoutes from "./routes/telemetry.js";
import tripRoutes from "./routes/trips.js";
import utilizationRoutes from "./routes/utilization.js";
import vehicleRoutes from "./routes/vehicles.js";
import { errorHandler, notFound } from "./middleware/error.js";

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: [config.frontendUrl, "http://localhost:5173"],
    credentials: false
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(morgan(config.env === "production" ? "combined" : "dev"));

app.get("/api/health", (_req, res) => {
  res.json({ data: { status: "ok", service: "fleetpulse-api" } });
});

app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/drivers", driverRoutes);
app.use("/api/devices", deviceRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/telemetry", telemetryRoutes);
app.use("/api/trips", tripRoutes);
app.use("/api/utilization", utilizationRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/financials", financialRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/routes", plannedRouteRoutes);
app.use("/api/geofences", geofenceRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/maintenance", maintenanceRoutes);
app.use("/api/fuel", fuelRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/safety", safetyRoutes);
app.use("/api/settings", settingsRoutes);

app.use(notFound);
app.use(errorHandler);
