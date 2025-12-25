// node-realtime/index.js
import "dotenv/config";
import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";

const app = express();

// =====================
// CONFIG
// =====================
const PORT = Number(process.env.PORT || 3001);
const SERVICE_KEY = process.env.SERVICE_KEY || "supersecretkey";
const ORIGINS = (process.env.ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// kalau ORIGINS kosong, izinkan semua (buat lokal cepat jalan)
const corsOptions = ORIGINS.length
  ? { origin: ORIGINS, credentials: true }
  : { origin: true, credentials: true };

app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));

const server = http.createServer(app);

const io = new Server(server, {
  cors: corsOptions,
});

// =====================
// SOCKET.IO
// =====================
io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  // join channel (room) untuk admin / dll
  socket.on("join", (channel) => {
    if (!channel) return;
    socket.join(channel);
    // optional debug:
    // console.log(`Socket ${socket.id} joined ${channel}`);
  });

  socket.on("disconnect", (reason) => {
    // console.log("Socket disconnected:", socket.id, reason);
  });
});

// =====================
// HEALTHCHECK
// =====================
app.get("/", (_req, res) => {
  res.json({
    ok: true,
    service: "node-realtime",
    port: PORT,
  });
});

// =====================
// PUBLISH EVENT (from Laravel)
// =====================
// Laravel akan POST ke:
//   http://127.0.0.1:3001/events/publish
// Header:
//   x-service-key: supersecretkey
// Body:
//   { event: "xxx", channels: ["admin"], data: {...} }
app.post("/events/publish", (req, res) => {
  const key = req.header("x-service-key");
  if (key !== SERVICE_KEY) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const body = req.body || {};
  const event = body.event;
  const channels = Array.isArray(body.channels) && body.channels.length ? body.channels : ["admin"];
  const data = body.data ?? {};

  if (!event || typeof event !== "string") {
    return res.status(422).json({ message: "event is required (string)" });
  }

  // broadcast ke channel/room
  channels.forEach((ch) => io.to(ch).emit(event, data));

  // debug kalau perlu
  console.log("Publish:", { event, channels });

  return res.json({ ok: true, event, channels });
});

// =====================
// START
// =====================
server.listen(PORT, () => {
  console.log(`Node realtime running on port ${PORT}`);
  if (ORIGINS.length) console.log("Allowed origins:", ORIGINS.join(", "));
});
