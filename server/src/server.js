import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { disconnectDatabase, startDatabase } from "./config/db.js";
import { loadEnv } from "./config/env.js";
import { describeError } from "./utils/redact.js";

const envFile = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

let env;
try {
  env = loadEnv(process.env);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

// A missing database does not stop the API. Health reports 503 until MongoDB is reachable.
await startDatabase(env.MONGODB_URI);

const app = createApp({
  clientOrigin: env.CLIENT_ORIGIN,
  maxUploadBytes: env.MAX_UPLOAD_BYTES,
  rateLimitMax: env.RATE_LIMIT_MAX,
  nodeEnv: env.NODE_ENV,
  trustProxy: env.TRUST_PROXY,
});

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`SpecDiff API listening on http://${env.HOST}:${env.PORT}`);
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${env.PORT} is already in use. Stop the other process or change PORT.`);
  } else {
    console.error(describeError(error));
  }
  process.exit(1);
});

let shuttingDown = false;

/** Stops accepting connections, closes MongoDB, and exits. Repeated signals are ignored. */
async function shutdown(signal) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`${signal} received, shutting down.`);
  const force = setTimeout(() => {
    console.error("Shutdown took longer than 10 seconds. Forcing exit.");
    process.exit(1);
  }, 10000);
  force.unref();
  server.close(async () => {
    server.closeIdleConnections();
    await disconnectDatabase();
    process.exit(0);
  });
  server.closeIdleConnections();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  console.error(describeError(reason));
  process.exit(1);
});
