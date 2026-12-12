import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { RULES } from "../../../src/engine/rules.js";

/** T-13: every rule in the table must be exercised by a test. The test sources are the evidence. */
describe("rules table coverage (T-13)", () => {
  const testDir = fileURLToPath(new URL(".", import.meta.url));
  const sources = readdirSync(testDir)
    .filter((name) => name.endsWith(".test.js"))
    .map((name) => readFileSync(`${testDir}${name}`, "utf8"))
    .join("\n");

  it.each(RULES.map((rule) => [rule.id]))("%s is referenced by a test", (id) => {
    expect(sources).toContain(id);
  });

  it("has unique IDs", () => {
    const ids = RULES.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
