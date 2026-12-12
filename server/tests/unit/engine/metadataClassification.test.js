import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../../src/engine/index.js";

function docWithSchema(schema) {
  return {
    openapi: "3.0.3",
    info: { title: "Metadata Test API", version: "1.0.0" },
    paths: {
      "/items": {
        get: {
          responses: {
            200: {
              description: "ok",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: { status: schema },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

describe("schema metadata classification (Engine 1.4.0)", () => {
  it("ignores non-contractual title and example changes without emitting SD-U004", () => {
    const oldDoc = docWithSchema({ type: "string", title: "Old Title", example: "pending" });
    const newDoc = docWithSchema({ type: "string", title: "New Title", example: "shipped" });

    const result = compareSpecs(oldDoc, newDoc);
    expect(result.verdict).toBe("Identical");
    expect(result.changes).toHaveLength(0);
  });

  it.each([
    ["readOnly", { type: "string", readOnly: false }, { type: "string", readOnly: true }],
    ["writeOnly", { type: "string", writeOnly: false }, { type: "string", writeOnly: true }],
    ["deprecated", { type: "string", deprecated: false }, { type: "string", deprecated: true }],
    ["xml", { type: "string", xml: { name: "old" } }, { type: "string", xml: { name: "new" } }],
  ])("retains explicit SD-U004 Needs review when %s changes", (keyword, oldSchema, newSchema) => {
    const result = compareSpecs(docWithSchema(oldSchema), docWithSchema(newSchema));
    expect(result.verdict).toBe("Needs review");
    expect(result.changes.some((c) => c.ruleId === "SD-U004" && c.keyword === keyword)).toBe(true);
  });
});
