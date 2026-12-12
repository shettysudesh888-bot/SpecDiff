import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../../src/engine/index.js";
import { makeDoc } from "../../helpers/specBuilder.js";
import { createSchemaContext, diffSchemas } from "../../../src/engine/schemaDiff.js";

describe("structured change identity", () => {
  it("keeps parameter identity unambiguous when names contain delimiters", () => {
    const operation = (parameters) => ({ parameters, responses: { 200: { description: "ok" } } });
    const oldDoc = makeDoc({
      "/a": { get: operation([{ in: "query", name: "a:b", required: false }]) },
    });
    const newDoc = makeDoc({
      "/a": { get: operation([{ in: "query", name: "a:b", required: true }]) },
    });
    const change = compareSpecs(oldDoc, newDoc).changes.find((item) => item.ruleId === "SD-B004");
    expect(change).toBeDefined();
  });
  it("keeps two required parameters on one operation separate", () => {
    const operation = (parameters) => ({ parameters, responses: { 200: { description: "ok" } } });
    const parameter = (name, required) => ({
      name,
      in: "query",
      required,
      schema: { type: "string" },
    });
    const oldDoc = makeDoc({
      "/a|b": { get: operation([parameter("a", false), parameter("b", false)]) },
    });
    const newDoc = makeDoc({
      "/a|b": { get: operation([parameter("a", true), parameter("b", true)]) },
    });
    const changes = compareSpecs(oldDoc, newDoc).changes.filter(
      (change) => change.ruleId === "SD-B004",
    );
    expect(changes).toHaveLength(2);
    expect(new Set(changes.map((change) => change.changeKey)).size).toBe(2);
    expect(JSON.parse(changes[0].changeKey)[0]).toBe("/a|b");
  });

  it("reaches the schema depth guard without overflowing on very deep input", () => {
    let oldSchema = { type: "string" };
    let newSchema = { type: "integer" };
    for (let i = 0; i < 15000; i += 1) {
      oldSchema = { type: "object", properties: { next: oldSchema } };
      newSchema = { type: "object", properties: { next: newSchema } };
    }
    const raw = [];
    diffSchemas(createSchemaContext({}, {}, raw), oldSchema, newSchema, "request", "#/schema", {
      path: "/a",
      method: "get",
    });
    expect(raw.some((change) => change.kind === "schema.depth")).toBe(true);
  });

  it("reports exhausted schema walk budget without comparing additional schemas", () => {
    const raw = [];
    const ctx = createSchemaContext({}, {}, raw);
    ctx.budget.remaining = 0;
    diffSchemas(ctx, { type: "string" }, { type: "integer" }, "request", "#/schema", {
      path: "/a",
      method: "get",
    });
    expect(raw.map((change) => change.kind)).toEqual(["schema.budget"]);
  });

  it("keeps the same rule on two methods and two operation paths distinct", () => {
    const operation = (required) => ({
      parameters: [{ name: "q", in: "query", required, schema: { type: "string" } }],
      responses: { 200: { description: "ok" } },
    });
    const make = (required) =>
      makeDoc({
        "/a": { get: operation(required), post: operation(required) },
        "/b": { get: operation(required) },
      });
    const changes = compareSpecs(make(false), make(true)).changes.filter(
      (change) => change.ruleId === "SD-B004",
    );
    expect(changes).toHaveLength(3);
    expect(new Set(changes.map((change) => change.changeKey)).size).toBe(3);
  });
});
