import http from "node:http";
import { Server } from "socket.io";
import { app } from "./app.js";
import { config } from "./config.js";
import { flagOfflineDevices, purgeExpiredLocationPings } from "./jobs/retention.js";
import { setIo } from "./lib/socket.js";
import { verifyAccessToken } from "./middleware/auth.js";

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: [config.frontendUrl, "http://localhost:5173"]
  }
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    const payload = verifyAccessToken(token);
    socket.user = payload;
    next();
  } catch (_error) {
    next(new Error("Authentication required for live tracking."));
  }
});

io.on("connection", (socket) => {
  socket.join(`organization:${socket.user.organizationId}`);
});

setIo(io);

server.listen(config.port, () => {
  console.log(`FleetPulse API listening on ${config.port}`);
});

setInterval(() => {
  flagOfflineDevices().catch(console.error);
}, 60 * 1000);

setInterval(() => {
  purgeExpiredLocationPings().catch(console.error);
}, 24 * 60 * 60 * 1000);

