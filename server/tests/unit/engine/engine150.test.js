import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../../src/engine/index.js";
import { findNotAnalysed } from "../../../src/engine/notAnalysed.js";

const doc = (extra = {}) => ({
  openapi: "3.0.3",
  info: { title: "Engine 1.5 API", version: "1.0.0" },
  paths: {
    "/orders": {
      get: {
        responses: {
          200: {
            description: "ok",
            content: {
              "application/json": {
                schema: { type: "object", properties: { id: { type: "string" } } },
              },
            },
          },
        },
      },
    },
  },
  ...extra,
});

describe("Engine 1.5.0: false Identical verdict coverage gaps", () => {
  it("detects document-level server URL changes", () => {
    const a = doc({ servers: [{ url: "https://api.example.com/v1" }] });
    const b = doc({ servers: [{ url: "https://api.example.com/v2" }] });
    const result = compareSpecs(a, b);
    expect(result.verdict).toBe("Needs review");
    expect(result.changes.some((c) => c.ruleId === "SD-U005")).toBe(true);
  });

  it("detects path-level and operation-level server changes", () => {
    const a = doc({
      paths: {
        "/orders": {
          servers: [{ url: "https://a.example.com" }],
          get: {
            servers: [{ url: "https://op-a.example.com" }],
            responses: { 200: { description: "ok" } },
          },
        },
      },
    });
    const b = doc({
      paths: {
        "/orders": {
          servers: [{ url: "https://b.example.com" }],
          get: {
            servers: [{ url: "https://op-b.example.com" }],
            responses: { 200: { description: "ok" } },
          },
        },
      },
    });
    const result = compareSpecs(a, b);
    expect(result.verdict).toBe("Needs review");
    expect(result.changes.filter((c) => c.ruleId === "SD-U005").length).toBeGreaterThanOrEqual(2);
  });

  it("detects response headers added, removed, or changed", () => {
    const a = doc({
      paths: {
        "/orders": {
          get: {
            responses: {
              200: {
                description: "ok",
                headers: {
                  "X-Rate-Limit": { schema: { type: "integer" } },
                },
              },
            },
          },
        },
      },
    });
    const b = doc({
      paths: {
        "/orders": {
          get: {
            responses: {
              200: {
                description: "ok",
                headers: {
                  "X-New-Header": { schema: { type: "string" } },
                },
              },
            },
          },
        },
      },
    });
    const result = compareSpecs(a, b);
    expect(result.verdict).toBe("Needs review");
    expect(result.changes.some((c) => c.ruleId === "SD-U005")).toBe(true);
  });

  it("detects parameter serialization changes (style, explode, allowReserved, allowEmptyValue, content)", () => {
    const a = doc({
      paths: {
        "/orders": {
          get: {
            parameters: [
              {
                name: "tags",
                in: "query",
                style: "form",
                explode: true,
                schema: { type: "array", items: { type: "string" } },
              },
            ],
            responses: { 200: { description: "ok" } },
          },
        },
      },
    });
    const b = doc({
      paths: {
        "/orders": {
          get: {
            parameters: [
              {
                name: "tags",
                in: "query",
                style: "pipeDelimited",
                explode: false,
                schema: { type: "array", items: { type: "string" } },
              },
            ],
            responses: { 200: { description: "ok" } },
          },
        },
      },
    });
    const result = compareSpecs(a, b);
    expect(result.verdict).toBe("Needs review");
    expect(result.changes.some((c) => c.ruleId === "SD-U005")).toBe(true);
  });

  it("detects schema type appearing or disappearing", () => {
    const a = doc({
      paths: {
        "/orders": {
          get: {
            responses: {
              200: {
                description: "ok",
                content: { "application/json": { schema: { properties: { id: {} } } } },
              },
            },
          },
        },
      },
    });
    const b = doc({
      paths: {
        "/orders": {
          get: {
            responses: {
              200: {
                description: "ok",
                content: {
                  "application/json": {
                    schema: { type: "object", properties: { id: { type: "string" } } },
                  },
                },
              },
            },
          },
        },
      },
    });
    const result = compareSpecs(a, b);
    expect(result.verdict).toBe("Needs review");
    expect(result.summary.unanalysed).toBeGreaterThan(0);
  });

  it("detects request or response schema appearing or disappearing", () => {
    const a = doc({
      paths: {
        "/orders": {
          get: {
            responses: {
              200: {
                description: "ok",
                content: { "application/json": {} },
              },
            },
          },
        },
      },
    });
    const b = doc({
      paths: {
        "/orders": {
          get: {
            responses: {
              200: {
                description: "ok",
                content: {
                  "application/json": {
                    schema: { type: "object", properties: { id: { type: "string" } } },
                  },
                },
              },
            },
          },
        },
      },
    });
    const result = compareSpecs(a, b);
    expect(result.verdict).toBe("Needs review");
    expect(result.summary.unanalysed).toBeGreaterThan(0);
  });

  it("detects operation deprecated and operationId changes", () => {
    const a = doc({
      paths: {
        "/orders": {
          get: {
            operationId: "listOrders",
            deprecated: false,
            responses: { 200: { description: "ok" } },
          },
        },
      },
    });
    const b = doc({
      paths: {
        "/orders": {
          get: {
            operationId: "getAllOrders",
            deprecated: true,
            responses: { 200: { description: "ok" } },
          },
        },
      },
    });
    const result = compareSpecs(a, b);
    expect(result.verdict).toBe("Needs review");
    expect(result.changes.filter((c) => c.ruleId === "SD-U005").length).toBeGreaterThanOrEqual(2);
  });

  it("does not hide unclassified document-level differences behind unrelated safe findings", () => {
    const a = doc({
      paths: {
        "/orders": {
          get: { summary: "List", responses: { 200: { description: "ok" } } },
        },
      },
      "x-custom-contract": { mode: "strict" },
    });
    const b = doc({
      paths: {
        "/orders": {
          get: { summary: "List orders", responses: { 200: { description: "ok" } } },
        },
      },
      "x-custom-contract": { mode: "relaxed" },
    });
    const result = compareSpecs(a, b);
    expect(result.verdict).toBe("Needs review");
    expect(result.summary.unanalysed).toBeGreaterThan(0);
  });

  it("keeps Breaking precedence even when unanalysed findings also exist", () => {
    const a = doc({ servers: [{ url: "https://a.example.com" }] });
    const b = doc({
      servers: [{ url: "https://b.example.com" }],
      paths: {},
    });
    const result = compareSpecs(a, b);
    expect(result.verdict).toBe("Breaking");
    expect(result.summary.breaking).toBeGreaterThan(0);
    expect(result.summary.unanalysed).toBeGreaterThan(0);
  });
});

describe("Engine 1.5.0: path-template normalization", () => {
  it("matches equivalent path templates /orders/{id} and /orders/{orderId} instead of false removal/addition", () => {
    const a = doc({
      paths: {
        "/orders/{id}": {
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          get: { responses: { 200: { description: "ok" } } },
        },
      },
    });
    const b = doc({
      paths: {
        "/orders/{orderId}": {
          parameters: [{ name: "orderId", in: "path", required: true, schema: { type: "string" } }],
          get: { responses: { 200: { description: "ok" } } },
        },
      },
    });
    const result = compareSpecs(a, b);
    expect(result.changes.some((c) => c.ruleId === "SD-B001")).toBe(false);
    expect(result.changes.some((c) => c.ruleId === "SD-S001")).toBe(false);
    expect(result.verdict).toBe("Needs review");
    expect(result.changes.some((c) => c.ruleId === "SD-U005")).toBe(true);
  });
});

describe("Engine 1.5.0: notAnalysed disclosure accuracy", () => {
  it("does not list implemented constraint keywords as not compared", () => {
    const d = doc({
      paths: {
        "/orders": {
          get: {
            responses: {
              200: {
                description: "ok",
                content: {
                  "application/json": {
                    schema: {
                      type: "string",
                      minLength: 1,
                      maxLength: 50,
                      pattern: "^[a-z]+$",
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    const notes = findNotAnalysed(d).join(" | ");
    expect(notes).not.toMatch(/schema validation keywords not compared:.*minLength/);
    expect(notes).not.toMatch(/schema validation keywords not compared:.*maxLength/);
    expect(notes).toMatch(/pattern/);
  });
});
