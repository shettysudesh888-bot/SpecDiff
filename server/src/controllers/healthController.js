import mongoose from "mongoose";

export function healthHandler(_req, res) {
  if (mongoose.connection.readyState === 1) {
    res.json({ status: "ok", database: "connected", uptimeSeconds: Math.round(process.uptime()) });
    return;
  }
  res.status(503).json({ status: "degraded", database: "disconnected" });
}
