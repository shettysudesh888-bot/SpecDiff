import { readFileSync } from "node:fs";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { Change } from "../../src/models/Change.js";
import { Comparison } from "../../src/models/Comparison.js";
import { ENGINE_VERSION } from "../../src/engine/constants.js";
import { clearDatabase, startTestDatabase, stopTestDatabase } from "../helpers/database.js";

const dbReady = await startTestDatabase();
const app = createApp({
  clientOrigin: "http://localhost:5173",
  maxUploadBytes: 1048576,
  rateLimitMax: 1000,
});
const fixture = (name) => readFileSync(new URL(`../fixtures/specs/${name}`, import.meta.url));

function uploadBuffer(name, buffer, apiName = "orders", versionLabel = "v1") {
  return request(app)
    .post("/api/specs")
    .field("apiName", apiName)
    .field("versionLabel", versionLabel)
    .attach("spec", buffer, { filename: name, contentType: "application/json" });
}

describe.runIf(dbReady)("CodeZero security review integration tests with MongoDB", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await clearDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  it("finding 2: persists unsupported (SD-U005) findings end-to-end and returns Needs review", async () => {
    const oldDoc = {
      openapi: "3.0.3",
      info: { title: "Hooks API", version: "1.0.0" },
      paths: { "/orders": { get: { responses: { 200: { description: "ok" } } } } },
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
      },
    };
    const newDoc = {
      ...oldDoc,
      components: {
        securitySchemes: { apiKey: { type: "apiKey", in: "header", name: "X-API-Key" } },
      },
    };

    const a = await uploadBuffer("old.json", Buffer.from(JSON.stringify(oldDoc)), "hooks", "v1");
    const b = await uploadBuffer("new.json", Buffer.from(JSON.stringify(newDoc)), "hooks", "v2");
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);

    const cmp = await request(app).post("/api/comparisons").send({
      oldSpecId: a.body.id,
      newSpecId: b.body.id,
      oldVersionLabel: "v1",
      newVersionLabel: "v2",
    });
    expect(cmp.status).toBe(201);
    expect(cmp.body.verdict).toBe("Needs review");
    expect(cmp.body.summary.unanalysed).toBe(1);

    const changes = await request(app).get(`/api/comparisons/${cmp.body.id}/changes`);
    expect(changes.status).toBe(200);
    expect(changes.body.items[0].ruleId).toBe("SD-U005");
    expect(changes.body.items[0].category).toBe("unsupported");

    const report = await request(app).get(`/api/comparisons/${cmp.body.id}/report.md`);
    expect(report.status).toBe(200);
    expect(report.text).toContain("Needs review");
  });

  it("finding 4: creates separate reports for identical specs with different version labels", async () => {
    const buf = fixture("orders-v1.yaml");
    const a = await uploadBuffer("orders-v1.yaml", buf, "orders", "v1");
    const b = await uploadBuffer("orders-v1.yaml", buf, "orders", "v2");

    const first = await request(app).post("/api/comparisons").send({
      oldSpecId: a.body.id,
      newSpecId: b.body.id,
      oldVersionLabel: "v1",
      newVersionLabel: "v2",
    });
    const second = await request(app).post("/api/comparisons").send({
      oldSpecId: a.body.id,
      newSpecId: b.body.id,
      oldVersionLabel: "1.0.0",
      newVersionLabel: "1.0.1",
    });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.id).not.toBe(first.body.id);
    expect(first.body.oldVersionLabel).toBe("v1");
    expect(first.body.newVersionLabel).toBe("v2");
    expect(second.body.oldVersionLabel).toBe("1.0.0");
    expect(second.body.newVersionLabel).toBe("1.0.1");
  });

  it("finding 6: does not expose sensitive internal exception text through comparison DTOs", async () => {
    const bufA = fixture("orders-v1.yaml");
    const bufB = fixture("orders-v2-breaking.yaml");
    const a = await uploadBuffer("orders-v1.yaml", bufA, "orders", "v1");
    const b = await uploadBuffer("orders-v2-breaking.yaml", bufB, "orders", "v2");

    const secret = "mongodb+srv://admin:SUPER_SECRET_PASSWORD@cluster.example.com/prod";
    vi.spyOn(Change, "insertMany").mockRejectedValueOnce(new Error(`Write failed: ${secret}`));

    const res = await request(app).post("/api/comparisons").send({
      oldSpecId: a.body.id,
      newSpecId: b.body.id,
      oldVersionLabel: "v1",
      newVersionLabel: "v2",
    });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("SUPER_SECRET_PASSWORD");

    const stored = await Comparison.findOne({ oldSpecId: a.body.id, newSpecId: b.body.id }).lean();
    const detail = await request(app).get(`/api/comparisons/${stored._id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.status).toBe("failed");
    expect(detail.body.failureMessage).not.toContain("SUPER_SECRET_PASSWORD");
    expect(detail.body.failureMessage).toBe("The comparison failed. Run it again.");
  });

  it("finding 1: fences stale worker inserts so reads only return the winning published run", async () => {
    const bufA = fixture("orders-v1.yaml");
    const bufB = fixture("orders-v2-breaking.yaml");
    const a = await uploadBuffer("orders-v1.yaml", bufA, "orders", "v1");
    const b = await uploadBuffer("orders-v2-breaking.yaml", bufB, "orders", "v2");

    const created = await request(app).post("/api/comparisons").send({
      oldSpecId: a.body.id,
      newSpecId: b.body.id,
      oldVersionLabel: "v1",
      newVersionLabel: "v2",
    });
    expect(created.status).toBe(201);
    const winningCount = (await request(app).get(`/api/comparisons/${created.body.id}/changes`))
      .body.total;

    // Simulate a stale worker writing a bogus change document with a different runToken.
    await Change.create({
      comparisonId: created.body.id,
      runToken: "stale-worker-token",
      severity: "safe",
      severityRank: 3,
      ruleId: "SD-S001",
      category: "path",
      path: "/stale-leak",
      message: "Should never be visible",
      suggestion: "None",
    });

    const afterStale = await request(app).get(`/api/comparisons/${created.body.id}/changes`);
    expect(afterStale.status).toBe(200);
    expect(afterStale.body.total).toBe(winningCount);
    expect(afterStale.body.items.some((i) => i.path === "/stale-leak")).toBe(false);

    // Ensure publishedRunToken is recorded on completed comparison and historical compatibility works.
    const doc = await Comparison.findById(created.body.id).lean();
    expect(doc.engineVersion).toBe(ENGINE_VERSION);
    expect(doc.publishedRunToken).toBeTruthy();
  });

  it("historical docs-only comparison returns consistent patch advice in DTO and Markdown", async () => {
    const buf = fixture("orders-v1.yaml");
    const a = await uploadBuffer("orders-v1.yaml", buf, "orders", "1.0.0");
    const legacy = await Comparison.create({
      apiName: "orders",
      oldSpecId: a.body.id,
      newSpecId: a.body.id,
      oldVersionLabel: "1.0.0",
      newVersionLabel: "1.0.1",
      engineVersion: "1.0.0",
      status: "completed",
      verdict: "Compatible",
      summary: { breaking: 0, risky: 0, unanalysed: 0, safe: 1 },
      semverRecommendation: null,
    });
    await Change.create({
      comparisonId: legacy._id,
      severity: "safe",
      severityRank: 3,
      ruleId: "SD-S007",
      category: "operation",
      path: "/orders",
      message: "Documentation only changed.",
      suggestion: "No action required.",
    });

    const dto = await request(app).get(`/api/comparisons/${legacy._id}`);
    expect(dto.status).toBe(200);
    expect(dto.body.semverRecommendation.bump).toBe("patch");

    const md = await request(app).get(`/api/comparisons/${legacy._id}/report.md`);
    expect(md.status).toBe(200);
    expect(md.text).toContain("**patch**");
  });
});
