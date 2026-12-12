/**
 * Behaviour fixed in the final review. These run without a database: every check below happens
 * before the first query, so they pass in CI runners and on machines without MongoDB.
 */
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { disconnectDatabase, startDatabase } from "../../src/config/db.js";

const CLIENT = "http://localhost:5173";
const app = createApp({ clientOrigin: CLIENT, maxUploadBytes: 1048576, rateLimitMax: 1000 });
const HEX = "66a1f0c2e4b0a1b2c3d4e5f6";

describe("boundary and query validation without a database", () => {
  it("accepts a file of exactly 1,048,576 bytes past the size check (AC-03 boundary)", async () => {
    // The content is not valid YAML, so the request fails at parsing (400), not at size (413).
    const exact = Buffer.alloc(1048576, "a");
    const response = await request(app)
      .post("/api/specs")
      .field("apiName", "orders")
      .field("versionLabel", "1.0.0")
      .attach("spec", exact, { filename: "edge.yaml", contentType: "application/x-yaml" });
    expect(response.status).not.toBe(413);
    expect(response.status).toBe(400);
  });

  it.each([0, 101])("rejects limit=%i on the changes list with 400 (T-23)", async (limit) => {
    const response = await request(app).get(`/api/comparisons/${HEX}/changes?limit=${limit}`);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("rejects an unknown query key on the changes list with 400 (T-23)", async () => {
    const response = await request(app).get(`/api/comparisons/${HEX}/changes?severty=breaking`);
    expect(response.status).toBe(400);
  });

  it("rejects an unknown query key on the comparison detail route with 400", async () => {
    const response = await request(app).get(`/api/comparisons/${HEX}?extra=1`);
    expect(response.status).toBe(400);
  });

  it("rejects an unknown query key on the report route with 400", async () => {
    const response = await request(app).get(`/api/comparisons/${HEX}/report.md?format=pdf`);
    expect(response.status).toBe(400);
  });

  it("rejects an unknown include value on a spec with 400", async () => {
    const response = await request(app).get(`/api/specs/${HEX}?include=secrets`);
    expect(response.status).toBe(400);
  });

  it("requires apiName on the spec list (blueprint section 6)", async () => {
    const response = await request(app).get("/api/specs");
    expect(response.status).toBe(400);
  });

  it("still returns 503 for a valid request when the database is down", async () => {
    const response = await request(app).get(`/api/comparisons/${HEX}`);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("DATABASE_UNAVAILABLE");
  });
});

describe("database startup does not stop the process (T-27)", () => {
  it("returns false and keeps the process alive when MongoDB cannot be reached", async () => {
    const started = await startDatabase("mongodb://127.0.0.1:1/specdiff_test", {
      attempts: 1,
      delayMs: 0,
      log: { error: () => {}, log: () => {} },
    });
    expect(started).toBe(false);
    await disconnectDatabase();
  }, 20000);
});
