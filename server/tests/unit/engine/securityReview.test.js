import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../../src/engine/index.js";
import { assertNoExternalRefs } from "../../../src/engine/refGuard.js";
import { AppError } from "../../../src/utils/errors.js";

const baseDoc = (extra = {}) => ({
  openapi: "3.0.3",
  info: { title: "Security Review API", version: "1.0.0" },
  paths: {},
  ...extra,
});

describe("CodeZero security finding 3: non-JSON media-type schema differences", () => {
  it("reports Needs review when an inline non-JSON media-type schema changes", () => {
    const oldDoc = baseDoc({
      paths: {
        "/export": {
          get: {
            responses: {
              200: {
                description: "ok",
                content: {
                  "application/xml": {
                    schema: { type: "object", properties: { id: { type: "string" } } },
                  },
                },
              },
            },
          },
        },
      },
    });
    const newDoc = baseDoc({
      paths: {
        "/export": {
          get: {
            responses: {
              200: {
                description: "ok",
                content: {
                  "application/xml": {
                    schema: { type: "object", properties: { id: { type: "integer" } } },
                  },
                },
              },
            },
          },
        },
      },
    });

    const result = compareSpecs(oldDoc, newDoc);
    expect(result.verdict).toBe("Needs review");
    expect(result.summary.unanalysed).toBeGreaterThan(0);
    expect(result.changes.some((c) => c.ruleId === "SD-U005")).toBe(true);
  });

  it("reports Needs review when a referenced non-JSON media-type schema changes", () => {
    const oldDoc = baseDoc({
      paths: {
        "/export": {
          post: {
            requestBody: {
              content: {
                "application/xml": {
                  schema: { $ref: "#/components/schemas/Payload" },
                },
              },
            },
            responses: { 200: { description: "ok" } },
          },
        },
      },
      components: {
        schemas: {
          Payload: { type: "object", properties: { code: { type: "string" } } },
        },
      },
    });
    const newDoc = baseDoc({
      paths: {
        "/export": {
          post: {
            requestBody: {
              content: {
                "application/xml": {
                  schema: { $ref: "#/components/schemas/Payload" },
                },
              },
            },
            responses: { 200: { description: "ok" } },
          },
        },
      },
      components: {
        schemas: {
          Payload: { type: "object", properties: { code: { type: "number" } } },
        },
      },
    });

    const result = compareSpecs(oldDoc, newDoc);
    expect(result.verdict).toBe("Needs review");
    expect(result.changes.some((c) => c.ruleId === "SD-U005")).toBe(true);
  });

  it("keeps Identical when non-JSON media-type schemas are unchanged", () => {
    const doc = baseDoc({
      paths: {
        "/export": {
          get: {
            responses: {
              200: {
                description: "ok",
                content: {
                  "text/plain": { schema: { type: "string" } },
                },
              },
            },
          },
        },
      },
    });

    const result = compareSpecs(doc, structuredClone(doc));
    expect(result.verdict).toBe("Identical");
  });
});

describe("CodeZero security finding 5: context-aware reference validation", () => {
  it("rejects external $ref inside a schema property literally named 'example'", () => {
    const doc = baseDoc({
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
                      properties: {
                        example: { $ref: "https://evil.example.com/sneaky.json" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    expect(() => assertNoExternalRefs("", doc)).toThrow(AppError);
  });

  it("rejects external $ref inside components.schemas literally named 'description'", () => {
    const doc = baseDoc({
      components: {
        schemas: {
          description: { $ref: "https://evil.example.com/desc.json" },
        },
      },
    });

    expect(() => assertNoExternalRefs("", doc)).toThrow(AppError);
  });

  it("allows $ref-like literal values inside actual Schema.example and ExampleObject.value", () => {
    const doc = baseDoc({
      paths: {
        "/items": {
          get: {
            responses: {
              200: {
                description: 'Docs mentioning "$ref": "https://example.com/doc.json"',
                content: {
                  "application/json": {
                    schema: {
                      type: "object",
                      default: { $ref: "https://example.com/default.json" },
                      example: { $ref: "https://example.com/example.json" },
                    },
                    examples: {
                      sample: {
                        value: { $ref: "https://example.com/example-obj.json" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    expect(() => assertNoExternalRefs("", doc)).not.toThrow();
  });
});
