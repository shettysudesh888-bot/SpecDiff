/**
 * HTTP behaviour that does not need a database. These run in every environment, including CI
 * runners where MongoDB is not available, because the checks happen before any query.
 */
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";

const CLIENT = "http://localhost:5173";
const app = createApp({ clientOrigin: CLIENT, maxUploadBytes: 1048576, rateLimitMax: 60 });

describe("HTTP surface without a database", () => {
  it("reports the API as degraded when MongoDB is not connected (T-27)", async () => {
    const response = await request(app).get("/api/health");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "degraded", database: "disconnected" });
  });

  it("returns the standard error shape for unknown routes", async () => {
    const response = await request(app).get("/api/nope");
    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({ code: "NOT_FOUND", details: [] });
  });

  it("hides framework identity and sets security headers", async () => {
    const response = await request(app).get("/api/health");
    expect(response.headers["x-powered-by"]).toBeUndefined();
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("allows only the configured client origin", async () => {
    const allowed = await request(app).get("/api/health").set("Origin", CLIENT);
    expect(allowed.headers["access-control-allow-origin"]).toBe(CLIENT);
    const other = await request(app).get("/api/health").set("Origin", "https://evil.example");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rejects an upload over the size limit with 413 before parsing (T-17, AC-03)", async () => {
    const oversized = Buffer.alloc(1048576 + 1, "a");
    const response = await request(app)
      .post("/api/specs")
      .field("apiName", "orders")
      .field("versionLabel", "1.0.0")
      .attach("spec", oversized, { filename: "big.yaml", contentType: "application/x-yaml" });
    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe("FILE_TOO_LARGE");
  });

  it("rejects a wrong file type with 415", async () => {
    const response = await request(app)
      .post("/api/specs")
      .field("apiName", "orders")
      .field("versionLabel", "1.0.0")
      .attach("spec", Buffer.from("openapi: 3.0.3"), {
        filename: "spec.txt",
        contentType: "text/plain",
      });
    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("rejects a malformed file with 400 and a position (T-14, AC-02)", async () => {
    const response = await request(app)
      .post("/api/specs")
      .field("apiName", "orders")
      .field("versionLabel", "1.0.0")
      .attach("spec", Buffer.from('{"openapi": "3.0.3", "paths": {'), {
        filename: "broken.json",
        contentType: "application/json",
      });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/line \d+, column \d+/);
  });

  it("rejects an external reference with 422 that names it (T-15, AC-05)", async () => {
    const yaml =
      "openapi: 3.0.3\ninfo: {title: t, version: '1'}\npaths: {}\ncomponents:\n  schemas:\n    Pet:\n      $ref: \"https://example.test/pet.yaml\"\n";
    const response = await request(app)
      .post("/api/specs")
      .field("apiName", "orders")
      .field("versionLabel", "1.0.0")
      .attach("spec", Buffer.from(yaml), {
        filename: "external.yaml",
        contentType: "application/x-yaml",
      });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("EXTERNAL_REF");
    expect(response.body.error.message).toContain("https://example.test/pet.yaml");
  });

  it("rejects an OpenAPI 3.1 document with 422 that names the version (T-18, AC-04)", async () => {
    const json = JSON.stringify({
      openapi: "3.1.0",
      info: { title: "t", version: "1" },
      paths: {},
    });
    const response = await request(app)
      .post("/api/specs")
      .field("apiName", "orders")
      .field("versionLabel", "1.0.0")
      .attach("spec", Buffer.from(json), { filename: "v31.json", contentType: "application/json" });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("SPEC_UNSUPPORTED_VERSION");
    expect(response.body.error.message).toContain("3.1.0");
  });

  it("validates a comparison body before touching the database", async () => {
    const response = await request(app)
      .post("/api/comparisons")
      .send({ oldSpecId: "x", newSpecId: "y" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("rate limits the upload and comparison routes after 60 requests in the window (T-28)", async () => {
    const limited = createApp({ clientOrigin: CLIENT, rateLimitMax: 60 });
    const body = { oldSpecId: "bad", newSpecId: "bad2" };
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const response = await request(limited).post("/api/comparisons").send(body);
      expect(response.status).toBe(400);
    }
    const blocked = await request(limited).post("/api/comparisons").send(body);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
  });

  it("rejects invalid JSON bodies with 400", async () => {
    const response = await request(app)
      .post("/api/comparisons")
      .set("Content-Type", "application/json")
      .send("{bad");
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("lists the built-in samples and serves each one", async () => {
    const list = await request(app).get("/api/samples");
    expect(list.status).toBe(200);
    expect(list.body.items.map((item) => item.name)).toEqual([
      "orders-v1",
      "orders-v2-safe",
      "orders-v2-breaking",
      "orders-v2-risky",
    ]);
    const sample = await request(app).get("/api/samples/orders-v1");
    expect(sample.status).toBe(200);
    expect(sample.text).toContain("openapi: 3.0.3");
  });

  it("refuses a sample name outside the allow list", async () => {
    const response = await request(app).get("/api/samples/..%2Fpackage");
    expect(response.status).toBe(400);
  });
});
