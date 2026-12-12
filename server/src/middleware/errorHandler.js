import mongoose from "mongoose";
import { ZodError } from "zod";
import { AppError } from "../utils/errors.js";
import { redactSecrets } from "../utils/redact.js";

export function notFound(_req, _res, next) {
  next(new AppError(404, "NOT_FOUND", "No route matches this request.", []));
}

/**
 * The only place errors become responses. Every response has the same shape. Internal details
 * never reach the client; stack traces go to the server log, and only in development.
 */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }
  let status = 500;
  let code = "INTERNAL_ERROR";
  let message = "An unexpected error occurred.";
  let details = [];

  if (error instanceof AppError) {
    ({ status, code, message, details } = error);
  } else if (error instanceof ZodError) {
    status = 400;
    code = "VALIDATION_FAILED";
    message = "The request is not valid.";
    details = error.issues.slice(0, 5).map((issue) => issue.message);
  } else if (error?.type === "entity.parse.failed") {
    status = 400;
    code = "VALIDATION_FAILED";
    message = "The request body is not valid JSON.";
  } else if (error?.type === "entity.too.large") {
    status = 413;
    code = "FILE_TOO_LARGE";
    message = "The request body is too large.";
  } else if (error instanceof mongoose.Error.CastError) {
    status = 400;
    code = "VALIDATION_FAILED";
    message = "A value in the request has the wrong type.";
  } else if (
    error instanceof mongoose.Error.DisconnectedError ||
    error?.name === "MongooseServerSelectionError" ||
    error?.name === "MongoServerSelectionError"
  ) {
    status = 503;
    code = "DATABASE_UNAVAILABLE";
    message = "The database is not available. Try again when it is back.";
  }

  if (status >= 500 && status !== 503) {
    const nodeEnv = req.app?.locals?.nodeEnv ?? "development";
    const text = nodeEnv === "development" ? (error?.stack ?? error?.message) : error?.message;
    console.error(redactSecrets(text ?? "Unknown error"));
  }
  res.status(status).json({ error: { code, message, details } });
}
