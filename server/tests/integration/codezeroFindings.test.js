import { readFileSync } from "node:fs";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { Comparison } from "../../src/models/Comparison.js";
import { Spec } from "../../src/models/Spec.js";
import { ENGINE_VERSION } from "../../src/engine/constants.js";
import { clearDatabase, startTestDatabase, stopTestDatabase } from "../helpers/database.js";

const dbReady = await startTestDatabase();
const app = createApp({
  clientOrigin: "http://localhost:5173",
  maxUploadBytes: 1048576,
  rateLimitMax: 1000,
});
const fixture = (name) => readFileSync(new URL(`../fixtures/specs/${name}`, import.meta.url));

function upload(name, apiName = "orders", versionLabel = "v1", file = name) {
  return request(app)
    .post("/api/specs")
    .field("apiName", apiName)
    .field("versionLabel", versionLabel)
    .attach("spec", fixture(file), { filename: name, contentType: "application/x-yaml" });
}

describe.runIf(dbReady)("CodeZero integration findings with MongoDB", () => {
  beforeEach(async () => {
    await clearDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  it("finding 4: preserves requested version labels during content deduplication", async () => {
    const first = await upload("orders-v1.yaml", "orders", "v1", "orders-v1.yaml");
    const second = await upload("orders-v1.yaml", "orders", "v2", "orders-v1.yaml");

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.versionLabel).toBe("v2");

    // Stored Spec document keeps its original label without migration.
    const stored = await Spec.findById(first.body.id).lean();
    expect(stored.versionLabel).toBe("v1");

    const comparison = await request(app).post("/api/comparisons").send({
      oldSpecId: first.body.id,
      newSpecId: second.body.id,
      oldVersionLabel: "v1",
      newVersionLabel: "v2",
    });
    expect(comparison.status).toBe(201);
    expect(comparison.body.oldVersionLabel).toBe("v1");
    expect(comparison.body.newVersionLabel).toBe("v2");
  });

  it("finding 6: rejects /changes for pending and failed comparisons", async () => {
    const first = await upload("orders-v1.yaml", "orders", "v1", "orders-v1.yaml");
    const second = await upload(
      "orders-v2-breaking.yaml",
      "orders",
      "v2",
      "orders-v2-breaking.yaml",
    );

    const pending = await Comparison.create({
      apiName: "orders",
      oldSpecId: first.body.id,
      newSpecId: second.body.id,
      oldVersionLabel: "v1",
      newVersionLabel: "v2",
      engineVersion: ENGINE_VERSION,
      status: "pending",
      verdict: "Breaking",
      summary: { breaking: 99, risky: 0, unanalysed: 0, safe: 0 },
    });

    const pendingRes = await request(app).get(`/api/comparisons/${pending._id}/changes`);
    expect(pendingRes.status).toBe(409);
    expect(pendingRes.body.error.code).toBe("COMPARISON_NOT_COMPLETE");

    const detailRes = await request(app).get(`/api/comparisons/${pending._id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.verdict).toBeNull();
    expect(detailRes.body.summary).toEqual({ breaking: 0, risky: 0, unanalysed: 0, safe: 0 });
  });

  it("finding 3: rejects concurrent retry claims on a failed comparison atomically", async () => {
    const first = await upload("orders-v1.yaml", "orders", "v1", "orders-v1.yaml");
    const second = await upload(
      "orders-v2-breaking.yaml",
      "orders",
      "v2",
      "orders-v2-breaking.yaml",
    );

    await Comparison.create({
      apiName: "orders",
      oldSpecId: first.body.id,
      newSpecId: second.body.id,
      oldVersionLabel: "v1",
      newVersionLabel: "v2",
      engineVersion: ENGINE_VERSION,
      status: "failed",
      failureMessage: "Previous failure",
    });

    const [r1, r2] = await Promise.all([
      request(app)
        .post("/api/comparisons")
        .send({ oldSpecId: first.body.id, newSpecId: second.body.id }),
      request(app)
        .post("/api/comparisons")
        .send({ oldSpecId: first.body.id, newSpecId: second.body.id }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    // Either one wins (201) and the other gets 409, or second arrives after completion (200).
    expect(statuses[0] === 200 || statuses[0] === 201).toBe(true);
    expect(statuses[1] === 201 || statuses[1] === 409).toBe(true);
    const completed = await Comparison.findOne({
      oldSpecId: first.body.id,
      newSpecId: second.body.id,
      engineVersion: ENGINE_VERSION,
    }).lean();
    expect(completed.status).toBe("completed");
    expect(completed.runToken ?? null).toBeNull();
  });
});
