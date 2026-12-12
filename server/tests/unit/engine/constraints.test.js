import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../../src/engine/index.js";
import { jsonBody, jsonResponse, makeDoc } from "../../helpers/specBuilder.js";
import { createSchemaContext, diffSchemas } from "../../../src/engine/schemaDiff.js";
import { classifyAll } from "../../../src/engine/classify.js";

function doc(schema, direction) {
  return makeDoc({
    "/a": {
      post:
        direction === "request"
          ? { requestBody: jsonBody(schema), responses: { 200: { description: "ok" } } }
          : { responses: { 200: jsonResponse(schema) } },
    },
  });
}

describe("directional constraint changes", () => {
  it.each(["minLength", "maxLength", "minItems", "maxItems", "minProperties", "maxProperties"])(
    "does not classify invalid %s bounds as compatible",
    (keyword) => {
      for (const value of [-1, 1.5, Infinity]) {
        const before = doc({ type: "string", [keyword]: 1 }, "request");
        const after = doc({ type: "string", [keyword]: value }, "request");
        expect(compareSpecs(before, after).changes.map((change) => change.ruleId)).toContain(
          "SD-U004",
        );
      }
    },
  );
  it("classifies unknown direction and invalid bounds conservatively", () => {
    const raw = [];
    const ctx = createSchemaContext({}, {}, raw);
    diffSchemas(
      ctx,
      { type: "string", minLength: 1 },
      { type: "string", minLength: 2 },
      null,
      "#/schema",
      { path: "/a", method: "get" },
    );
    expect(classifyAll(raw).map((change) => change.ruleId)).toEqual(["SD-U004"]);
    const changes = compareSpecs(
      doc({ type: "number", minimum: 1 }, "request"),
      doc({ type: "number", minimum: Infinity }, "request"),
    ).changes;
    expect(changes.map((change) => change.ruleId)).toContain("SD-U004");
  });

  it.each(["allOf", "oneOf", "anyOf", "not"])(
    "does not classify constraints inside changed %s",
    (keyword) => {
      const value = keyword === "not" ? { type: "string" } : [{ type: "string" }];
      const before = { type: "string", [keyword]: value, minLength: 1 };
      const after = { type: "string", [keyword]: value, minLength: 2 };
      expect(
        compareSpecs(doc(before, "request"), doc(after, "request")).changes.map(
          (change) => change.ruleId,
        ),
      ).toEqual(["SD-U001"]);
    },
  );
  it.each([
    "minLength",
    "minItems",
    "minProperties",
    "minimum",
    "maxLength",
    "maxItems",
    "maxProperties",
    "maximum",
    "uniqueItems",
  ])("classifies adding and removing %s in each direction", (keyword) => {
    const plain = { type: "object" };
    const constrained = { type: "object", [keyword]: keyword === "uniqueItems" ? true : 3 };
    for (const [direction, added, removed] of [
      ["request", "SD-B012", "SD-S010"],
      ["response", "SD-S011", "SD-R008"],
    ]) {
      expect(
        compareSpecs(doc(plain, direction), doc(constrained, direction)).changes.map(
          (c) => c.ruleId,
        ),
      ).toContain(added);
      expect(
        compareSpecs(doc(constrained, direction), doc(plain, direction)).changes.map(
          (c) => c.ruleId,
        ),
      ).toContain(removed);
      expect(
        compareSpecs(doc(constrained, direction), doc(structuredClone(constrained), direction))
          .changes,
      ).toEqual([]);
    }
  });

  it.each(["minimum", "maximum"])("handles exclusive changes for %s", (keyword) => {
    const exclusive = keyword === "minimum" ? "exclusiveMinimum" : "exclusiveMaximum";
    const inclusive = { type: "number", [keyword]: 5 };
    const strict = { ...inclusive, [exclusive]: true };
    for (const [direction, added, removed] of [
      ["request", "SD-B012", "SD-S010"],
      ["response", "SD-S011", "SD-R008"],
    ]) {
      expect(
        compareSpecs(doc(inclusive, direction), doc(strict, direction)).changes.map(
          (c) => c.ruleId,
        ),
      ).toContain(added);
      expect(
        compareSpecs(doc(strict, direction), doc(inclusive, direction)).changes.map(
          (c) => c.ruleId,
        ),
      ).toContain(removed);
    }
  });

  it.each(["pattern", "multipleOf"])(
    "reports changed %s for review in both directions",
    (keyword) => {
      for (const direction of ["request", "response"]) {
        const first = { type: "string", [keyword]: keyword === "pattern" ? "a" : 2 };
        const second = { type: "string", [keyword]: keyword === "pattern" ? "b" : 3 };
        expect(
          compareSpecs(doc(first, direction), doc(second, direction)).changes.map((c) => c.ruleId),
        ).toEqual(["SD-U004"]);
      }
    },
  );
  it.each(["minLength", "minItems", "minProperties"])("treats absent %s as zero", (keyword) => {
    const a = { type: "object" };
    const b = { type: "object", [keyword]: 0 };
    expect(compareSpecs(doc(a, "request"), doc(b, "request")).changes).toEqual([]);
    expect(compareSpecs(doc(b, "request"), doc(a, "request")).changes).toEqual([]);
  });

  it.each([
    "minLength",
    "minItems",
    "minProperties",
    "minimum",
    "maxLength",
    "maxItems",
    "maxProperties",
    "maximum",
  ])("classifies tightening and loosening %s in both directions", (keyword) => {
    const lower = keyword.startsWith("min");
    const loose = { type: "object", [keyword]: lower ? 2 : 5 };
    const tight = { type: "object", [keyword]: lower ? 3 : 4 };
    for (const [direction, stricter, looser] of [
      ["request", "SD-B012", "SD-S010"],
      ["response", "SD-S011", "SD-R008"],
    ]) {
      expect(
        compareSpecs(doc(loose, direction), doc(tight, direction)).changes.map((c) => c.ruleId),
      ).toContain(stricter);
      expect(
        compareSpecs(doc(tight, direction), doc(loose, direction)).changes.map((c) => c.ruleId),
      ).toContain(looser);
    }
  });

  it("handles default flags and exclusive bounds", () => {
    const compare = (a, b) => compareSpecs(doc(a, "request"), doc(b, "request")).changes;
    expect(
      compare(
        { type: "number", minimum: 5 },
        { type: "number", minimum: 5, exclusiveMinimum: false },
      ),
    ).toEqual([]);
    expect(compare({ type: "array" }, { type: "array", uniqueItems: false })).toEqual([]);
    expect(
      compare(
        { type: "number", minimum: 5 },
        { type: "number", minimum: 5, exclusiveMinimum: true },
      )[0].ruleId,
    ).toBe("SD-B012");
    expect(compare({ type: "string" }, { type: "string", maxLength: 0 })[0].ruleId).toBe("SD-B012");
  });
  it.each([
    ["request", 2, 3, "SD-B012"],
    ["request", 3, 2, "SD-S010"],
    ["response", 2, 3, "SD-S011"],
    ["response", 3, 2, "SD-R008"],
  ])("classifies %s minimum length %i to %i as %s", (direction, oldValue, newValue, rule) => {
    const changes = compareSpecs(
      doc({ type: "string", minLength: oldValue }, direction),
      doc({ type: "string", minLength: newValue }, direction),
    ).changes;
    expect(changes.map((item) => item.ruleId)).toContain(rule);
  });

  it("treats pattern changes as SD-U004", () => {
    const changes = compareSpecs(
      doc({ type: "string", pattern: "a" }, "request"),
      doc({ type: "string", pattern: "b" }, "request"),
    ).changes;
    expect(changes.map((item) => item.ruleId)).toContain("SD-U004");
  });

  it("reports changed unknown keywords but ignores unchanged ones", () => {
    const a = { type: "string", "x-policy": "old" };
    const b = { type: "string", "x-policy": "new" };
    expect(
      compareSpecs(doc(a, "request"), doc(b, "request")).changes.map((c) => c.ruleId),
    ).toContain("SD-U004");
    const unchanged = compareSpecs(doc(a, "request"), doc(structuredClone(a), "request"));
    expect(unchanged.changes).toEqual([]);
    expect(unchanged.notAnalysed.join(" ")).toContain("x-policy");
  });

  it("evaluates a shared referenced schema in request and response directions", () => {
    const sharedDoc = (minLength) => {
      const schema = { $ref: "#/components/schemas/Shared" };
      const result = makeDoc({
        "/a": { post: { requestBody: jsonBody(schema), responses: { 200: jsonResponse(schema) } } },
      });
      result.components = { schemas: { Shared: { type: "string", minLength } } };
      return result;
    };
    const changes = compareSpecs(sharedDoc(2), sharedDoc(3)).changes;
    expect(changes.map((change) => change.ruleId)).toEqual(
      expect.arrayContaining(["SD-B012", "SD-S011"]),
    );
    expect(new Set(changes.map((change) => change.changeKey)).size).toBe(changes.length);
  });

  it("keeps multiple constraint keywords at the same location distinct", () => {
    const before = doc({ type: "string", minLength: 1, maxLength: 10 }, "request");
    const after = doc({ type: "string", minLength: 2, maxLength: 8 }, "request");
    const changes = compareSpecs(before, after).changes.filter(
      (change) => change.ruleId === "SD-B012",
    );
    expect(changes).toHaveLength(2);
    expect(new Set(changes.map((change) => change.changeKey)).size).toBe(2);
  });

  it("uses response direction for response header schemas", () => {
    const headerDoc = (maxLength) =>
      makeDoc({
        "/a": {
          get: {
            responses: {
              200: {
                description: "ok",
                headers: { "X-Value": { schema: { type: "string", maxLength } } },
              },
            },
          },
        },
      });
    expect(compareSpecs(headerDoc(5), headerDoc(8)).changes.map((c) => c.ruleId)).toContain(
      "SD-R008",
    );
  });

  it("reports changed discriminators and still compares other changes when the discriminator is unchanged", () => {
    const oldSchema = { type: "object", discriminator: { propertyName: "kind" }, minProperties: 1 };
    const changedDiscriminator = { ...oldSchema, discriminator: { propertyName: "type" } };
    const changedBound = { ...oldSchema, minProperties: 2 };
    expect(
      compareSpecs(doc(oldSchema, "request"), doc(changedDiscriminator, "request")).changes.map(
        (c) => c.ruleId,
      ),
    ).toContain("SD-U001");
    expect(
      compareSpecs(doc(oldSchema, "request"), doc(changedBound, "request")).changes.map(
        (c) => c.ruleId,
      ),
    ).toContain("SD-B012");
  });
});
