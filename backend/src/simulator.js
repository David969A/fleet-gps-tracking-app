import "dotenv/config";
import { prisma } from "./lib/prisma.js";

const backendUrl = process.env.SIMULATOR_BACKEND_URL || "http://localhost:4000";
const intervalMs = Number(process.env.SIMULATOR_INTERVAL_MS || 4500);

const simulatorRoutes = {
  "B-101-FLT": [
    [44.4268, 26.1025],
    [44.4293, 26.1072],
    [44.4331, 26.1117],
    [44.4386, 26.1165],
    [44.4441, 26.1212],
    [44.4501, 26.1265],
    [44.4441, 26.1212],
    [44.4386, 26.1165]
  ],
  "B-202-LOG": [
    [44.4654, 26.0856],
    [44.4615, 26.0918],
    [44.4562, 26.0994],
    [44.4497, 26.1081],
    [44.4435, 26.1161],
    [44.4383, 26.1254],
    [44.4435, 26.1161]
  ],
  "B-303-SRV": [
    [44.4074, 26.1152],
    [44.4138, 26.1141],
    [44.4212, 26.1123],
    [44.4282, 26.1094],
    [44.4363, 26.1071],
    [44.4443, 26.1052],
    [44.4363, 26.1071]
  ],
  "B-404-VAN": [
    [44.4377, 26.0496],
    [44.4369, 26.0618],
    [44.4356, 26.0761],
    [44.4345, 26.0898],
    [44.4337, 26.1027],
    [44.4318, 26.1174],
    [44.4337, 26.1027]
  ],
  "B-505-EXP": [
    [44.4754, 26.0692],
    [44.4681, 26.0738],
    [44.4597, 26.0816],
    [44.4527, 26.0901],
    [44.4457, 26.1001],
    [44.4392, 26.1119],
    [44.4457, 26.1001]
  ]
};

const cursorByDevice = new Map();

const speedOverrides = {
  "B-101-FLT": { 1: 76, 2: 24, 3: 58 },
  "B-202-LOG": { 0: 0, 1: 0, 2: 0, 3: 46 },
  "B-303-SRV": { 4: 41, 5: 108, 6: 36 },
  "B-404-VAN": { 4: 68, 5: 121, 6: 22 },
  "B-505-EXP": { 0: 0, 1: 0, 2: 0, 3: 42 }
};

function telemetryFor(device) {
  const plate = device.vehicle.licensePlate;
  const route = simulatorRoutes[plate];
  const nextIndex = ((cursorByDevice.get(device.id) || 0) + 1) % route.length;
  cursorByDevice.set(device.id, nextIndex);
  const [latitude, longitude] = route[nextIndex];
  const idlePulse = nextIndex % route.length === 0;
  const speedBase = idlePulse ? 0 : 28 + nextIndex * 7;
  const speedKmh = speedOverrides[plate]?.[nextIndex] ?? speedBase;
  const currentOdometer = device.vehicle.currentOdometerKm || 10000;
  const fuelLevel = Math.max(8, (device.vehicle.fuelLevelPercent || 65) - nextIndex * 0.12);

  return {
    deviceCode: device.deviceCode,
    deviceToken: device.deviceToken,
    latitude,
    longitude,
    speedKmh,
    heading: (nextIndex * 42 + 35) % 360,
    odometerKm: Number((currentOdometer + 0.45 + nextIndex * 0.08).toFixed(2)),
    fuelLevelPercent: Number(fuelLevel.toFixed(1)),
    recordedAt: new Date().toISOString()
  };
}

async function sendTelemetry(device) {
  const route = simulatorRoutes[device.vehicle.licensePlate];

  if (!route) {
    return;
  }

  const response = await fetch(`${backendUrl}/api/telemetry/location`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(telemetryFor(device))
  });

  if (!response.ok) {
    const message = await response.text();
    console.error(`Simulator rejected ${device.deviceCode}: ${response.status} ${message}`);
  }
}

async function loadDevices() {
  return prisma.trackerDevice.findMany({
    where: { deviceCode: { startsWith: "DEMO-" } },
    include: { vehicle: true }
  });
}

async function tick() {
  const devices = await loadDevices();

  if (!devices.length) {
    console.log("Simulator is waiting for seeded demo tracker devices.");
    return;
  }

  await Promise.all(devices.map(sendTelemetry));
  console.log(`Simulator sent ${devices.filter((device) => simulatorRoutes[device.vehicle.licensePlate]).length} pings.`);
}

console.log(`FleetPulse GPS simulator targeting ${backendUrl} every ${intervalMs} ms.`);
tick().catch(console.error);
setInterval(() => tick().catch(console.error), intervalMs);
