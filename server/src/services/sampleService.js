import { readFile } from "node:fs/promises";
import { AppError } from "../utils/errors.js";

/** Built-in demonstration specs. Only these names can be read, so no path comes from the request. */
const SAMPLES = Object.freeze({
  "orders-v1": { label: "Orders API 1.0.0 (baseline)", file: "orders-v1.yaml" },
  "orders-v2-safe": { label: "Orders API 2.0.0 (safe changes)", file: "orders-v2-safe.yaml" },
  "orders-v2-breaking": {
    label: "Orders API 2.0.0 (breaking changes)",
    file: "orders-v2-breaking.yaml",
  },
  "orders-v2-risky": { label: "Orders API 2.0.0 (risky changes)", file: "orders-v2-risky.yaml" },
});

export const SAMPLE_NAMES = Object.freeze(Object.keys(SAMPLES));

const SAMPLE_DIR = new URL("../../samples/", import.meta.url);

export function listSamples() {
  return SAMPLE_NAMES.map((name) => ({
    name,
    label: SAMPLES[name].label,
    fileName: `${name}.yaml`,
  }));
}

export async function readSample(name) {
  const sample = SAMPLES[name];
  if (!sample) {
    throw new AppError(404, "NOT_FOUND", "No sample with that name exists.");
  }
  return readFile(new URL(sample.file, SAMPLE_DIR), "utf8");
}
