import { rateLimit } from "express-rate-limit";
import { AppError } from "../utils/errors.js";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** Fixed-window limiter per IP address. Each app instance gets its own counter, so tests stay isolated. */
export function createRateLimiter({ max, windowMs = FIFTEEN_MINUTES }) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(
        new AppError(
          429,
          "RATE_LIMITED",
          "Too many requests. Wait a few minutes and try again.",
          [],
        ),
      );
    },
  });
}
