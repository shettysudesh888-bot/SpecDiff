import { Router } from "express";
import {
  getSpecHandler,
  listSpecsHandler,
  uploadSpecHandler,
} from "../controllers/specController.js";
import { requireDatabase } from "../middleware/requireDatabase.js";
import { validateParams, validateQuery } from "../middleware/validate.js";
import { idParams, specDetailQuery, specListQuery } from "../validation/schemas.js";

export function specRoutes({ limiter, upload }) {
  const router = Router();
  router.post("/", limiter, upload, uploadSpecHandler);
  router.get("/", validateQuery(specListQuery), requireDatabase, listSpecsHandler);
  router.get(
    "/:id",
    validateParams(idParams),
    validateQuery(specDetailQuery),
    requireDatabase,
    getSpecHandler,
  );
  return router;
}
