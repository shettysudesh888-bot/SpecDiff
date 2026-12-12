import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../../src/engine/index.js";
import { parseSpecText } from "../../../src/engine/parseSpec.js";
import { loadFixture } from "../../helpers/fixtures.js";
import { captureEvidence } from "../../../src/engine/evidence.js";
import { makeDoc, jsonResponse } from "../../helpers/specBuilder.js";

describe("evidence from the original document", () => {
  it.each(["parameter", "requestBody", "response"])(
    "preserves referenced %s containers while comparing resolved schemas",
    (kind) => {
      function document(minLength) {
        const schema = { type: "string", minLength };
        const component =
          kind === "parameter"
            ? { name: "q", in: "query", schema }
            : kind === "requestBody"
              ? { content: { "application/json": { schema } } }
              : { description: "ok", content: { "application/json": { schema } } };
        const reference = {
          $ref: `#/components/${kind === "parameter" ? "parameters" : kind === "requestBody" ? "requestBodies" : "responses"}/Shared`,
        };
        const operation = {
          responses: { 200: kind === "response" ? reference : { description: "ok" } },
        };
        if (kind === "parameter") operation.parameters = [reference];
        if (kind === "requestBody") operation.requestBody = reference;
        const result = makeDoc({ "/a": { post: operation } });
        result.components = {
          [kind === "parameter"
            ? "parameters"
            : kind === "requestBody"
              ? "requestBodies"
              : "responses"]: { Shared: component },
        };
        return result;
      }
      const changes = compareSpecs(document(1), document(2)).changes;
      const change = changes.find((item) => item.keyword === "minLength");
      expect(change).toBeDefined();
      expect(JSON.parse(change.evidence.old.text)).toHaveProperty("$ref");
      expect(JSON.parse(change.evidence.new.text)).toHaveProperty("$ref");
    },
  );
  it("shows the added required parameter in the breaking sample", () => {
    const oldDoc = parseSpecText(loadFixture("orders-v1.yaml")).doc;
    const newDoc = parseSpecText(loadFixture("orders-v2-breaking.yaml")).doc;
    const change = compareSpecs(oldDoc, newDoc).changes.find((item) => item.ruleId === "SD-B003");
    expect(change.evidence.old.state).toBe("absent");
    expect(change.evidence.new.state).toBe("present");
    expect(JSON.parse(change.evidence.new.text)).toMatchObject({
      name: "tenantId",
      in: "query",
      required: true,
    });
  });

  it.each([false, true])(
    "keeps removed property evidence as written (referenced: %s)",
    (referenced) => {
      const oldSchema = {
        type: "object",
        properties: {
          gone: referenced
            ? { $ref: "#/components/schemas/Gone" }
            : { type: "string", minLength: 2 },
        },
      };
      const newSchema = { type: "object", properties: {} };
      const oldDoc = makeDoc({ "/a": { get: { responses: { 200: jsonResponse(oldSchema) } } } });
      const newDoc = makeDoc({ "/a": { get: { responses: { 200: jsonResponse(newSchema) } } } });
      oldDoc.components = { schemas: { Gone: { type: "string", minLength: 2 } } };
      newDoc.components = structuredClone(oldDoc.components);
      const change = compareSpecs(oldDoc, newDoc).changes.find((item) => item.ruleId === "SD-B010");
      expect(JSON.parse(change.evidence.old.text)).toEqual(oldSchema.properties.gone);
      expect(change.evidence.new.state).toBe("absent");
    },
  );
});

describe("bounded evidence serialisation", () => {
  it("distinguishes null, absence and exhausted comparison budget", () => {
    expect(captureEvidence(undefined).state).toBe("absent");
    expect(captureEvidence(null)).toMatchObject({ state: "null", text: "null" });
    expect(captureEvidence({}, { remaining: 0 })).toMatchObject({
      state: "unavailable",
      reason: "Evidence budget exhausted for this comparison",
    });
  });

  it.each([7999, 8000, 8001])("reports the actual serialised length at %i characters", (length) => {
    const value = "a".repeat(length - 2);
    expect(captureEvidence(value)).toMatchObject({
      originalLength: length,
      truncated: length > 8000,
      lengthCapped: false,
    });
  });

  it("does not split a surrogate pair at the output boundary", () => {
    const evidence = captureEvidence(`${"a".repeat(7998)}😀end`);
    expect(evidence.text.length).toBe(7999);
    expect(evidence.truncated).toBe(true);
  });

  it("marks cycles and repeats shared non-cyclic values", () => {
    const child = { value: 1 };
    const value = { a: child, b: child };
    value.self = value;
    expect(JSON.parse(captureEvidence(value).text)).toEqual({
      a: child,
      b: child,
      self: "[circular reference]",
    });
  });

  it("reports depth and node limits separately from character limits", () => {
    let value = {};
    for (let i = 0; i < 60; i += 1) value = { next: value };
    expect(captureEvidence(value)).toMatchObject({
      truncated: true,
      reason: "depth",
      lengthCapped: false,
    });
    expect(captureEvidence(Array.from({ length: 6000 }, () => 1))).toMatchObject({
      truncated: true,
      reason: "node",
      lengthCapped: false,
    });
  });

  it("does not mislabel a node limit as a million characters", () => {
    const result = captureEvidence(Array.from({ length: 6000 }, () => 1));
    expect(result.lengthCapped).toBe(false);
    expect(result.originalLength).toBeNull();
  });

  it("reports the measurement ceiling only after one million characters", () => {
    expect(captureEvidence("x".repeat(1_000_001))).toMatchObject({
      truncated: true,
      lengthCapped: true,
      originalLength: null,
      reason: "character",
    });
  });

  it("reports exhaustion of the shared comparison budget separately", () => {
    const budget = { remaining: 2 };
    expect(captureEvidence([1, 2], budget)).toEqual({
      state: "unavailable",
      reason: "Evidence budget exhausted for this comparison",
    });
    expect(captureEvidence("another", budget)).toMatchObject({
      state: "unavailable",
      reason: "Evidence budget exhausted for this comparison",
    });
  });

  it("contains failures from getters", () => {
    const value = {
      get bad() {
        throw new Error("bad");
      },
    };
    expect(captureEvidence(value)).toEqual({
      state: "unavailable",
      reason: "Evidence serialisation failed",
    });
  });

  it("bounds work on a 100,000-key object and handles non-JSON values deterministically", () => {
    const large = Object.fromEntries(
      Array.from({ length: 100000 }, (_, index) => [`key${index}`, index]),
    );
    expect(captureEvidence(large)).toMatchObject({
      truncated: true,
      reason: "node",
      lengthCapped: false,
    });
    expect(
      JSON.parse(
        captureEvidence({ z: NaN, a: new Date("2020-01-01T00:00:00Z"), omitted: undefined }).text,
      ),
    ).toEqual({ a: "2020-01-01T00:00:00.000Z", z: "NaN" });
  });

  it("preserves circular aliases produced by the YAML parser", () => {
    const { doc } = parseSpecText(
      "openapi: 3.0.3\ninfo: &info\n  title: test\n  recursive: *info\n",
    );
    expect(captureEvidence(doc.info).text).toContain("[circular reference]");
  });
});
