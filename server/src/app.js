import cors from "cors";
import express from "express";
import helmet from "helmet";
import { apiRouter } from "./routes/index.js";
import { createRateLimiter } from "./middleware/rateLimit.js";
import { createUpload } from "./middleware/upload.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

/**
 * Builds the Express application without listening on a port, so tests can call it directly.
 */
export function createApp({
  clientOrigin,
  maxUploadBytes = 1048576,
  rateLimitMax = 60,
  nodeEnv = "development",
  trustProxy = 0,
}) {
  const app = express();
  app.disable("x-powered-by");
  app.locals.nodeEnv = nodeEnv;
  if (trustProxy > 0) {
    app.set("trust proxy", trustProxy);
  }

  app.use(helmet());
  // Only the configured client origin receives a CORS header. Any other origin gets none.
  app.use(
    cors({
      origin: (origin, callback) => callback(null, origin === clientOrigin ? origin : false),
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  app.use(
    "/api",
    apiRouter({
      limiter: createRateLimiter({ max: rateLimitMax }),
      upload: createUpload(maxUploadBytes),
    }),
  );
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
