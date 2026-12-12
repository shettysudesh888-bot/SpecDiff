import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../../src/engine/index.js";
import { assertNoExternalRefs } from "../../../src/engine/refGuard.js";
import { parseSpecText } from "../../../src/engine/parseSpec.js";
import { AppError } from "../../../src/utils/errors.js";

const baseDoc = (extra = {}) => ({
  openapi: "3.0.3",
  info: { title: "Orders API", version: "1.0.0" },
  paths: {},
  ...extra,
});

describe("CodeZero finding 1: local Path Item $ref resolution", () => {
  it("resolves local Path Item references before comparing operations", () => {
    const oldDoc = baseDoc({
      paths: { "/orders": { $ref: "#/components/x-pathItems/Orders" } },
      components: {
        "x-pathItems": {
          Orders: {
            get: {
              responses: { 200: { description: "ok" } },
            },
            delete: {
              responses: { 204: { description: "deleted" } },
            },
          },
        },
      },
    });
    const newDoc = baseDoc({
      paths: { "/orders": { $ref: "#/components/x-pathItems/Orders" } },
      components: {
        "x-pathItems": {
          Orders: {
            get: {
              responses: { 200: { description: "ok" } },
            },
          },
        },
      },
    });

    const result = compareSpecs(oldDoc, newDoc);
    expect(result.verdict).toBe("Breaking");
    expect(result.changes.some((c) => c.ruleId === "SD-B001" && c.method === "delete")).toBe(true);
  });

  it("compares path-level parameters from referenced Path Items", () => {
    const oldDoc = baseDoc({
      paths: { "/orders/{id}": { $ref: "#/components/x-pathItems/OrderById" } },
      components: {
        "x-pathItems": {
          OrderById: {
            parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
            get: { responses: { 200: { description: "ok" } } },
          },
        },
      },
    });
    const newDoc = baseDoc({
      paths: { "/orders/{id}": { $ref: "#/components/x-pathItems/OrderById" } },
      components: {
        "x-pathItems": {
          OrderById: {
            parameters: [
              { name: "id", in: "path", required: true, schema: { type: "string" } },
              { name: "tenant", in: "header", required: true, schema: { type: "string" } },
            ],
            get: { responses: { 200: { description: "ok" } } },
          },
        },
      },
    });

    const result = compareSpecs(oldDoc, newDoc);
    expect(result.verdict).toBe("Breaking");
    expect(result.changes.some((c) => c.ruleId === "SD-B003")).toBe(true);
  });
});

describe("CodeZero finding 2: unsupported changes prevent misleading verdicts", () => {
  it("reports Needs review instead of Identical when webhooks change", () => {
    const oldDoc = baseDoc({
      paths: { "/orders": { get: { responses: { 200: { description: "ok" } } } } },
      webhooks: { orderCreated: { post: { responses: { 200: { description: "ok" } } } } },
    });
    const newDoc = baseDoc({
      paths: { "/orders": { get: { responses: { 200: { description: "ok" } } } } },
      webhooks: { orderCreated: { post: { responses: { 202: { description: "accepted" } } } } },
    });

    const result = compareSpecs(oldDoc, newDoc);
    expect(result.verdict).toBe("Needs review");
    expect(result.summary.unanalysed).toBeGreaterThan(0);
    expect(result.changes.some((c) => c.ruleId === "SD-U005")).toBe(true);
  });

  it("reports Needs review instead of Compatible when securitySchemes change alongside a safe change", () => {
    const oldDoc = baseDoc({
      paths: {
        "/orders": {
          get: { summary: "List", responses: { 200: { description: "ok" } } },
        },
      },
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
      },
    });
    const newDoc = baseDoc({
      paths: {
        "/orders": {
          get: { summary: "List orders", responses: { 200: { description: "ok" } } },
        },
      },
      components: {
        securitySchemes: { apiKey: { type: "apiKey", in: "header", name: "X-API-Key" } },
      },
    });

    const result = compareSpecs(oldDoc, newDoc);
    expect(result.verdict).toBe("Needs review");
    expect(result.summary.unanalysed).toBeGreaterThan(0);
  });

  it("reports Needs review when operation-level security changes", () => {
    const oldDoc = baseDoc({
      paths: {
        "/orders": {
          get: { security: [{ bearerAuth: [] }], responses: { 200: { description: "ok" } } },
        },
      },
    });
    const newDoc = baseDoc({
      paths: {
        "/orders": {
          get: { security: [], responses: { 200: { description: "ok" } } },
        },
      },
    });

    const result = compareSpecs(oldDoc, newDoc);
    expect(result.verdict).toBe("Needs review");
    expect(result.changes.some((c) => c.ruleId === "SD-U005")).toBe(true);
  });

  it("keeps Identical verdict when unsupported constructs are unchanged", () => {
    const doc = baseDoc({
      paths: { "/orders": { get: { responses: { 200: { description: "ok" } } } } },
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
      },
    });

    const result = compareSpecs(doc, structuredClone(doc));
    expect(result.verdict).toBe("Identical");
    expect(result.changes).toHaveLength(0);
  });
});

describe("CodeZero finding 5: context-aware parsed reference validation", () => {
  it("allows $ref-like strings inside descriptions, summaries, examples, and YAML comments", () => {
    const yaml = `
openapi: 3.0.3
info:
  title: Ref Example API
  version: 1.0.0
  description: 'Mentions "$ref": "https://example.com/not-a-ref.json" in prose.'
# $ref: https://example.com/comment-only.yaml
paths:
  /items:
    get:
      summary: 'Shows $ref: ../example.yaml in text'
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: object
                properties:
                  payload:
                    type: object
                    example:
                      $ref: https://example.com/sample-payload.json
`;
    const { doc } = parseSpecText(yaml);
    expect(() => assertNoExternalRefs(yaml, doc)).not.toThrow();
  });

  it("still rejects real external $ref values in parsed document positions", () => {
    const doc = baseDoc({
      paths: {
        "/items": {
          get: {
            responses: {
              200: {
                description: "ok",
                content: {
                  "application/json": {
                    schema: { $ref: "https://evil.example.com/schema.json" },
                  },
                },
              },
            },
          },
        },
      },
    });
    expect(() => assertNoExternalRefs("", doc)).toThrow(AppError);
    try {
      assertNoExternalRefs("", doc);
    } catch (error) {
      expect(error.status).toBe(422);
      expect(error.code).toBe("EXTERNAL_REF");
    }
  });
});
