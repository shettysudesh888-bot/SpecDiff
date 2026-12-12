import { Router } from "express";
import { getSampleHandler, listSamplesHandler } from "../controllers/sampleController.js";

export function sampleRoutes() {
  const router = Router();
  router.get("/", listSamplesHandler);
  router.get("/:name", getSampleHandler);
  return router;
}
