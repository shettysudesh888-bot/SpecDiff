import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../src/engine/index.js";
import { goldenText } from "../helpers/golden.js";
import { loadFixture } from "../helpers/fixtures.js";
import { parseSpecText } from "../../src/engine/parseSpec.js";

const GOLDEN = new URL("../golden/orders-v1-to-v2-breaking.report.json", import.meta.url);

/** T-29: the engine output for the sample pair must match the golden file byte for byte. */
describe("golden regression (T-29)", () => {
  it("matches the recorded report for the sample pair exactly", () => {
    const result = compareSpecs(
      parseSpecText(loadFixture("orders-v1.yaml")).doc,
      parseSpecText(loadFixture("orders-v2-breaking.yaml")).doc,
    );
    expect(goldenText(result)).toBe(readFileSync(GOLDEN, "utf8"));
  });
});
