/**
 * Full API flows against a real MongoDB instance. Runs when TEST_MONGODB_URI is set, or when
 * mongodb-memory-server can download its binary. Otherwise the whole suite is skipped with a reason.
 */
import { readFileSync } from "node:fs";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { Change } from "../../src/models/Change.js";
import { Comparison } from "../../src/models/Comparison.js";
import { clearDatabase, startTestDatabase, stopTestDatabase } from "../helpers/database.js";

const dbReady = await startTestDatabase();
const app = createApp({
  clientOrigin: "http://localhost:5173",
  maxUploadBytes: 1048576,
  rateLimitMax: 1000,
});
const fixture = (name) => readFileSync(new URL(`../fixtures/specs/${name}`, import.meta.url));

function upload(name, apiName = "orders", versionLabel = "1.0.0", file = name) {
  return request(app)
    .post("/api/specs")
    .field("apiName", apiName)
    .field("versionLabel", versionLabel)
    .attach("spec", fixture(file), { filename: name, contentType: "application/x-yaml" });
}

async function comparePair(oldId, newId) {
  return request(app).post("/api/comparisons").send({ oldSpecId: oldId, newSpecId: newId });
}

describe.runIf(dbReady)("API with MongoDB", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await clearDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  it("stores and returns added-parameter evidence from the original document", async () => {
    const oldSpec = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const newSpec = await upload(
      "orders-v2-breaking.yaml",
      "orders",
      "2.0.0",
      "orders-v2-breaking.yaml",
    );
    const comparison = await comparePair(oldSpec.body.id, newSpec.body.id);
    const stored = await Change.findOne({
      comparisonId: comparison.body.id,
      ruleId: "SD-B003",
    }).lean();
    expect(stored.evidence.old.state).toBe("absent");
    expect(JSON.parse(stored.evidence.new.text)).toMatchObject({
      name: "tenantId",
      in: "query",
      required: true,
    });
    const response = await request(app).get(
      `/api/comparisons/${comparison.body.id}/changes?limit=100`,
    );
    expect(response.body.items.find((item) => item.ruleId === "SD-B003").evidence).toEqual(
      stored.evidence,
    );
  });

  it("filters comparison history and changes on the server", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const b = await upload("orders-v2-breaking.yaml", "orders", "2.0.0", "orders-v2-breaking.yaml");
    const comparison = await comparePair(a.body.id, b.body.id);
    const history = await request(app).get("/api/comparisons?verdict=Breaking&q=RDe");
    expect(history.status).toBe(200);
    expect(history.body.total).toBe(1);
    const changes = await request(app).get(
      `/api/comparisons/${comparison.body.id}/changes?severity=breaking&method=GET`,
    );
    expect(changes.status).toBe(200);
    expect(changes.body.total).toBeGreaterThan(0);
    expect(
      changes.body.items.every((item) => item.method === "get" && item.severity === "breaking"),
    ).toBe(true);
    expect((await request(app).get("/api/comparisons?verdict=unknown")).status).toBe(400);
    expect(
      (await request(app).get(`/api/comparisons/${comparison.body.id}/changes?method=TRACE`))
        .status,
    ).toBe(400);
  });

  it("preserves a legacy report while creating a separate current-engine rerun", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const b = await upload("orders-v2-breaking.yaml", "orders", "2.0.0", "orders-v2-breaking.yaml");
    const legacy = await Comparison.create({
      apiName: "orders",
      oldSpecId: a.body.id,
      newSpecId: b.body.id,
      oldVersionLabel: "1.0.0",
      newVersionLabel: "2.0.0",
      engineVersion: "1.0.0",
      status: "completed",
      verdict: "Breaking",
      summary: { breaking: 1 },
    });
    await Change.create({
      comparisonId: legacy.id,
      severity: "breaking",
      severityRank: 0,
      ruleId: "SD-B003",
      category: "parameter",
      method: "get",
      path: "/orders",
      location: "#/paths/~1orders/get",
      oldValue: "(absent)",
      newValue: "(absent)",
      message: "Legacy change",
      suggestion: "Review",
    });
    const before = await Comparison.findById(legacy.id).lean();
    const legacyChanges = await request(app).get(`/api/comparisons/${legacy.id}/changes`);
    expect(legacyChanges.body.items[0].evidence.old).toEqual({
      state: "unavailable",
      reason: "Evidence not recorded by engine 1.0.0",
    });
    expect(legacyChanges.body.items[0].oldValue).toBe("(not recorded)");
    expect(legacyChanges.body.items[0].newValue).toBe("(not recorded)");
    const rerun = await comparePair(a.body.id, b.body.id);
    expect(rerun.status).toBe(201);
    expect(rerun.body.engineVersion).toBe("1.5.0");
    expect(rerun.body.id).not.toBe(legacy.id);
    expect((await comparePair(a.body.id, b.body.id)).status).toBe(200);
    expect(await Comparison.findById(legacy.id).lean()).toEqual(before);
    expect(await Comparison.countDocuments({ oldSpecId: a.body.id, newSpecId: b.body.id })).toBe(2);
  });

  it("produces a classified report from two valid uploads (AC-01)", async () => {
    const oldSpec = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const newSpec = await upload(
      "orders-v2-breaking.yaml",
      "orders",
      "2.0.0",
      "orders-v2-breaking.yaml",
    );
    expect(oldSpec.status).toBe(201);
    expect(newSpec.status).toBe(201);

    const comparison = await comparePair(oldSpec.body.id, newSpec.body.id);
    expect(comparison.status).toBe(201);
    expect(comparison.body).toMatchObject({ status: "completed", verdict: "Breaking" });
    expect(comparison.body.summary.breaking).toBeGreaterThan(0);
  });

  it("returns the existing spec for a duplicate upload with 200 (T-19)", async () => {
    const first = await upload("orders-v1.yaml");
    const second = await upload("orders-v1.yaml");
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
  });

  it("refuses to compare specs with different API names (T-20)", async () => {
    const a = await upload("orders-v1.yaml", "orders");
    const b = await upload("orders-v1.yaml", "payments");
    const response = await comparePair(a.body.id, b.body.id);
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("API_NAME_MISMATCH");
  });

  it("returns the same comparison for the same pair without running it again (T-21, AC-08)", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const b = await upload("orders-v2-breaking.yaml", "orders", "2.0.0", "orders-v2-breaking.yaml");
    const first = await comparePair(a.body.id, b.body.id);
    const second = await comparePair(a.body.id, b.body.id);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
  });

  it("pages and filters changes on the server (T-22)", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const b = await upload("orders-v2-breaking.yaml", "orders", "2.0.0", "orders-v2-breaking.yaml");
    const comparison = await comparePair(a.body.id, b.body.id);
    const id = comparison.body.id;
    const total = comparison.body.summary.breaking;
    const page = await request(app).get(
      `/api/comparisons/${id}/changes?severity=breaking&limit=10&page=2`,
    );
    expect(page.status).toBe(200);
    expect(page.body.total).toBe(total);
    expect(page.body.items.every((item) => item.severity === "breaking")).toBe(true);
    expect(page.body.page).toBe(2);
    const prefix = await request(app).get(`/api/comparisons/${id}/changes?path=%2Forders`);
    expect(prefix.status).toBe(200);
    expect(prefix.body.total).toBeGreaterThan(0);
    expect(prefix.body.items.every((item) => item.path.startsWith("/orders"))).toBe(true);
  });

  it("rejects out-of-range paging and unknown query keys (T-23)", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const b = await upload("orders-v2-breaking.yaml", "orders", "2.0.0", "orders-v2-breaking.yaml");
    const id = (await comparePair(a.body.id, b.body.id)).body.id;
    expect((await request(app).get(`/api/comparisons/${id}/changes?limit=101`)).status).toBe(400);
    expect(
      (await request(app).get(`/api/comparisons/${id}/changes?severityy=breaking`)).status,
    ).toBe(400);
  });

  it("exports a Markdown report that lists every breaking change (T-24, AC-09)", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const b = await upload("orders-v2-breaking.yaml", "orders", "2.0.0", "orders-v2-breaking.yaml");
    const comparison = await comparePair(a.body.id, b.body.id);
    const response = await request(app).get(`/api/comparisons/${comparison.body.id}/report.md`);
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/markdown");
    const breakingRows = response.text.split("\n").filter((line) => /^\| SD-B\d{3} /.test(line));
    expect(breakingRows).toHaveLength(comparison.body.summary.breaking);
  });

  it("refuses to export a comparison that is still pending (T-25)", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const b = await upload("orders-v2-breaking.yaml", "orders", "2.0.0", "orders-v2-breaking.yaml");
    const comparison = await comparePair(a.body.id, b.body.id);
    await Comparison.updateOne({ _id: comparison.body.id }, { status: "pending" });
    const response = await request(app).get(`/api/comparisons/${comparison.body.id}/report.md`);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("COMPARISON_NOT_COMPLETE");
  });

  it("marks a comparison failed when the change write fails, then recovers on retry (T-26)", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const b = await upload("orders-v2-breaking.yaml", "orders", "2.0.0", "orders-v2-breaking.yaml");
    vi.spyOn(Change, "insertMany").mockRejectedValueOnce(new Error("forced write failure"));

    const failed = await comparePair(a.body.id, b.body.id);
    expect(failed.status).toBe(500);
    expect(failed.body.error.code).toBe("COMPARISON_FAILED");
    const stored = await Comparison.findOne({ oldSpecId: a.body.id, newSpecId: b.body.id });
    expect(stored.status).toBe("failed");
    expect(await Change.countDocuments({ comparisonId: stored._id })).toBe(0);

    vi.restoreAllMocks();
    const retried = await comparePair(a.body.id, b.body.id);
    expect(retried.status).toBe(201);
    expect(retried.body.id).toBe(String(stored._id));
    expect(retried.body.status).toBe("completed");
  });

  it("keeps summary counts equal to stored changes per severity (AC-07)", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const b = await upload("orders-v2-risky.yaml", "orders", "2.0.0", "orders-v2-risky.yaml");
    const comparison = await comparePair(a.body.id, b.body.id);
    for (const severity of ["breaking", "risky", "unanalysed", "safe"]) {
      const count = await Change.countDocuments({ comparisonId: comparison.body.id, severity });
      expect(comparison.body.summary[severity]).toBe(count);
    }
  });

  it("lists specs for an API and returns a stored document on request", async () => {
    await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    await upload("orders-v2-safe.yaml", "orders", "2.0.0", "orders-v2-safe.yaml");
    const list = await request(app).get("/api/specs?apiName=orders");
    expect(list.body.total).toBe(2);
    const [first] = list.body.items;
    const detail = await request(app).get(`/api/specs/${first.id}?include=document`);
    expect(detail.body.document.openapi).toBe("3.0.3");
  });

  it("reports an identical comparison with zero changes when a spec is compared with itself (AC-10)", async () => {
    const a = await upload("orders-v1.yaml", "orders", "1.0.0", "orders-v1.yaml");
    const comparison = await comparePair(a.body.id, a.body.id);
    expect(comparison.status).toBe(201);
    expect(comparison.body).toMatchObject({ status: "completed", verdict: "Identical" });
    expect(await Change.countDocuments({ comparisonId: comparison.body.id })).toBe(0);
  });
});
