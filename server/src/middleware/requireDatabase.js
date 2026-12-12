import mongoose from "mongoose";
import { AppError } from "../utils/errors.js";

/** True when the MongoDB connection is open. */
export function isDatabaseReady() {
  return mongoose.connection.readyState === 1;
}

/** Throws a 503 while MongoDB is unavailable. Services call this before their first query. */
export function ensureDatabase() {
  if (!isDatabaseReady()) {
    throw new AppError(
      503,
      "DATABASE_UNAVAILABLE",
      "The database is not available. Try again when it is back.",
      [],
    );
  }
}

/** Middleware form, used by read routes where the query needs the database before validation. */
export function requireDatabase(_req, _res, next) {
  try {
    ensureDatabase();
    next();
  } catch (error) {
    next(error);
  }
}
