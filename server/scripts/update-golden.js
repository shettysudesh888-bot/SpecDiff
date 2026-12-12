/**
 * Regenerates the golden report for the sample pair. Run only when a rule changes on purpose,
 * then review the diff of tests/golden in the same commit and bump ENGINE_VERSION.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compareSpecs } from "../src/engine/index.js";
import { parseSpecText } from "../src/engine/parseSpec.js";
import { goldenText } from "../tests/helpers/golden.js";

const fixture = (name) =>
  readFileSync(new URL(`../tests/fixtures/specs/${name}`, import.meta.url), "utf8");
const result = compareSpecs(
  parseSpecText(fixture("orders-v1.yaml")).doc,
  parseSpecText(fixture("orders-v2-breaking.yaml")).doc,
);
const target = fileURLToPath(
  new URL("../tests/golden/orders-v1-to-v2-breaking.report.json", import.meta.url),
);
writeFileSync(target, goldenText(result));
console.log(`Wrote ${target} with ${result.changes.length} changes.`);
