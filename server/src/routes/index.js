import { Router } from "express";
import { comparisonRoutes } from "./comparisonRoutes.js";
import { healthRoutes } from "./healthRoutes.js";
import { sampleRoutes } from "./sampleRoutes.js";
import { specRoutes } from "./specRoutes.js";

export function apiRouter({ limiter, upload }) {
  const router = Router();
  router.use(healthRoutes());
  router.use("/specs", specRoutes({ limiter, upload }));
  router.use("/comparisons", comparisonRoutes({ limiter }));
  router.use("/samples", sampleRoutes());
  return router;
}
