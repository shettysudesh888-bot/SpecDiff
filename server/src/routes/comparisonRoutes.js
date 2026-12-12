import { Router } from "express";
import {
  createComparisonHandler,
  getComparisonHandler,
  listChangesHandler,
  listComparisonsHandler,
  reportHandler,
} from "../controllers/comparisonController.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { validateParams, validateQuery } from "../middleware/validate.js";
import { changeListQuery, comparisonListQuery, idParams, noQuery } from "../validation/schemas.js";

export function comparisonRoutes({ limiter }) {
  const router = Router();
  router.post("/", limiter, createComparisonHandler);
  router.get("/", validateQuery(comparisonListQuery), requireDatabase, listComparisonsHandler);
  router.get(
    "/:id",
    validateParams(idParams),
    validateQuery(noQuery),
    requireDatabase,
    getComparisonHandler,
  );
  router.get(
    "/:id/changes",
    validateParams(idParams),
    validateQuery(changeListQuery),
    requireDatabase,
    listChangesHandler,
  );
  router.get(
    "/:id/report.md",
    validateParams(idParams),
    validateQuery(noQuery),
    requireDatabase,
    reportHandler,
  );
  return router;
}
