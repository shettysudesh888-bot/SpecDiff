import mongoose from "mongoose";
import { describeError } from "../utils/redact.js";

/**
 * Connects to MongoDB with a fixed number of attempts. Queries are filtered by sanitizeFilter,
 * which strips operator keys from user input before it reaches the driver.
 */
export async function connectDatabase(uri, { attempts = 5, delayMs = 2000, log = console } = {}) {
  mongoose.set("sanitizeFilter", true);
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      return;
    } catch (error) {
      log.error(
        `MongoDB connection attempt ${attempt} of ${attempts} failed: ${describeError(error)}`,
      );
      if (attempt === attempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return undefined;
}

const RETRY_INTERVAL_MS = 15000;
let retryTimer = null;

/**
 * Starts the database connection without ever stopping the process. The first attempts follow
 * connectDatabase. If they all fail, the API keeps serving (health reports 503 and data routes
 * return DATABASE_UNAVAILABLE) and a background timer keeps retrying until MongoDB is reachable.
 */
export async function startDatabase(uri, { log = console, attempts = 5, delayMs = 2000 } = {}) {
  try {
    await connectDatabase(uri, { attempts, delayMs, log });
    return true;
  } catch {
    log.error(
      `MongoDB is unavailable. The API is running in degraded mode and will retry every ${RETRY_INTERVAL_MS / 1000} seconds.`,
    );
    scheduleRetry(uri, log);
    return false;
  }
}

function scheduleRetry(uri, log) {
  if (retryTimer) {
    return;
  }
  retryTimer = setInterval(async () => {
    if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) {
      return;
    }
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      log.log("MongoDB connected. The API is now fully available.");
      clearInterval(retryTimer);
      retryTimer = null;
    } catch (error) {
      log.error(`MongoDB still unavailable: ${describeError(error)}`);
    }
  }, RETRY_INTERVAL_MS);
  retryTimer.unref();
}

export async function disconnectDatabase() {
  if (retryTimer) {
    clearInterval(retryTimer);
    retryTimer = null;
  }
  await mongoose.disconnect();
}
