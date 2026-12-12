import { Router } from "express";
import { healthHandler } from "../controllers/healthController.js";

export function healthRoutes() {
  const router = Router();
  router.get("/health", healthHandler);
  return router;
}
