/**
 * Corrections made in the final review. Each test names the blueprint requirement it covers.
 * Rule SD-U003 is referenced here so the rules table coverage test (T-13) sees it.
 */
import { describe, expect, it } from "vitest";
import { compareSpecs, verdictFor } from "../../../src/engine/index.js";
import { findUnanalysedSchemaParts } from "../../../src/engine/notAnalysed.js";
import { classify, ruleIdFor } from "../../../src/engine/classify.js";
import { jsonBody, jsonResponse, makeDoc } from "../../helpers/specBuilder.js";

const withSchema = (schema) =>
  makeDoc({
    "/pets": {
      post: {
        requestBody: jsonBody(schema),
        responses: { 200: jsonResponse({ type: "string" }) },
      },
    },
  });

describe("array items presence (SD-U003)", () => {
  it("reports items removed from an array schema as unanalysed, not hidden (SD-U003)", () => {
    const oldDoc = withSchema({ type: "array", items: { type: "string" } });
    const newDoc = withSchema({ type: "array" });
    const result = compareSpecs(oldDoc, newDoc);
    expect(result.changes.map((change) => change.ruleId)).toEqual(["SD-U003"]);
    expect(result.verdict).toBe("Needs review");
  });

  it("reports items added to an array schema as SD-U003", () => {
    const result = compareSpecs(
      withSchema({ type: "array" }),
      withSchema({ type: "array", items: { type: "string" } }),
    );
    expect(result.changes.map((change) => change.ruleId)).toEqual(["SD-U003"]);
  });

  it("still compares items when both sides have them (type change is SD-B008)", () => {
    const result = compareSpecs(
      withSchema({ type: "array", items: { type: "string" } }),
      withSchema({ type: "array", items: { type: "integer" } }),
    );
    expect(result.changes.map((change) => change.ruleId)).toEqual(["SD-B008"]);
  });

  it("maps the presence kind to SD-U003 in the classifier", () => {
    expect(ruleIdFor({ kind: "schema.itemsPresence", direction: "request" })).toBe("SD-U003");
    expect(
      classify({ kind: "schema.itemsPresence", direction: "request", path: "/x" }).severity,
    ).toBe("unanalysed");
  });
});

describe("not-analysed reporting (blueprint section 4)", () => {
  it("names discriminator so polymorphic schemas are never silently treated as compared", () => {
    const doc = makeDoc(
      {},
      {
        schemas: { Pet: { type: "object", discriminator: { propertyName: "kind" } } },
      },
    );
    expect(findUnanalysedSchemaParts(doc)).toContain("discriminator (schema polymorphism)");
  });

  it("names validation keywords that require manual review without misreporting compared constraints", () => {
    const doc = withSchema({ type: "string", maxLength: 10, pattern: "^a" });
    const parts = findUnanalysedSchemaParts(doc);
    expect(parts).toEqual(["schema validation keywords requiring manual review: pattern"]);
  });

  it("returns the not-analysed list from compareSpecs for both documents", () => {
    const oldDoc = withSchema({ type: "string" });
    const newDoc = withSchema({ type: "string", pattern: "^[a-z]+$" });
    expect(compareSpecs(oldDoc, newDoc).notAnalysed).toEqual([
      "schema validation keywords requiring manual review: pattern",
    ]);
  });

  it("reports nothing when no unanalysed construct is present", () => {
    expect(findUnanalysedSchemaParts(withSchema({ type: "string" }))).toEqual([]);
  });
});

describe("verdict for unanalysed-only results", () => {
  it("is Needs review when only unanalysed changes exist", () => {
    expect(verdictFor({ breaking: 0, risky: 0, unanalysed: 1, safe: 0 })).toBe("Needs review");
  });
});
