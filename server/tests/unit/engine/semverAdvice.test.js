import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { parseSemver, recommendSemver } from "../../../src/engine/semverAdvice.js";
import { renderReport } from "../../../src/engine/reportMarkdown.js";

const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));

describe("parseSemver", () => {
  it("parses valid semver with optional leading v and prerelease", () => {
    expect(parseSemver("1.2.3")).toMatchObject({ major: 1, minor: 2, patch: 3, prerelease: null });
    expect(parseSemver("v0.4.2-beta.1")).toMatchObject({
      major: 0,
      minor: 4,
      patch: 2,
      prerelease: "beta.1",
    });
  });

  it("returns null for non-semver labels", () => {
    expect(parseSemver("v1")).toBeNull();
    expect(parseSemver("release-jan")).toBeNull();
    expect(parseSemver("")).toBeNull();
    expect(parseSemver(null)).toBeNull();
  });
});

describe("recommendSemver", () => {
  it("recommends major on breaking changes for >= 1.0.0 and flags insufficient increments", () => {
    const rec = recommendSemver({
      summary: { breaking: 2, risky: 0, unanalysed: 0, safe: 0 },
      changes: [],
      oldVersionLabel: "1.2.3",
      newVersionLabel: "1.3.0",
    });
    expect(rec.bump).toBe("major");
    expect(rec.suggestedVersion).toBe("2.0.0");
    expect(rec.status).toBe("insufficient");
    expect(rec.versionCheck).toBe("insufficient");
  });

  it("marks sufficient major increment as aligned", () => {
    const rec = recommendSemver({
      summary: { breaking: 1, risky: 0, unanalysed: 0, safe: 0 },
      changes: [],
      oldVersionLabel: "1.2.3",
      newVersionLabel: "2.0.0",
    });
    expect(rec.status).toBe("aligned");
    expect(rec.versionCheck).toBe("sufficient");
  });

  it("handles pre-1.0.0 breaking changes with minor bump guidance", () => {
    const rec = recommendSemver({
      summary: { breaking: 1, risky: 0, unanalysed: 0, safe: 0 },
      changes: [],
      oldVersionLabel: "0.3.1",
      newVersionLabel: "0.4.0",
    });
    expect(rec.bump).toBe("minor");
    expect(rec.suggestedVersion).toBe("0.4.0");
    expect(rec.status).toBe("aligned");
  });

  it("recommends review for risky or unanalysed changes", () => {
    const risky = recommendSemver({
      summary: { breaking: 0, risky: 2, unanalysed: 0, safe: 0 },
      changes: [],
      oldVersionLabel: "1.0.0",
      newVersionLabel: "1.1.0",
    });
    expect(risky.bump).toBe("review");
    expect(risky.suggestedVersion).toBeNull();
    expect(risky.versionCheck).toBe("manual_review");

    const unanalysed = recommendSemver({
      summary: { breaking: 0, risky: 0, unanalysed: 1, safe: 2 },
      changes: [],
      oldVersionLabel: "1.0.0",
      newVersionLabel: "1.1.0",
    });
    expect(unanalysed.bump).toBe("review");
  });

  it("recommends minor for safe feature additions and patch for docs-only changes", () => {
    const minor = recommendSemver({
      summary: { breaking: 0, risky: 0, unanalysed: 0, safe: 2 },
      changes: [{ ruleId: "SD-S001" }, { ruleId: "SD-S007" }],
      oldVersionLabel: "1.0.0",
      newVersionLabel: "1.0.1",
    });
    expect(minor.bump).toBe("minor");
    expect(minor.suggestedVersion).toBe("1.1.0");
    expect(minor.status).toBe("insufficient");

    const patch = recommendSemver({
      summary: { breaking: 0, risky: 0, unanalysed: 0, safe: 1 },
      changes: [{ ruleId: "SD-S007" }],
      oldVersionLabel: "1.0.0",
      newVersionLabel: "1.0.1",
    });
    expect(patch.bump).toBe("patch");
    expect(patch.suggestedVersion).toBe("1.0.1");
    expect(patch.status).toBe("aligned");
  });

  it("recommends none when there are zero changes", () => {
    const rec = recommendSemver({
      summary: { breaking: 0, risky: 0, unanalysed: 0, safe: 0 },
      changes: [],
      oldVersionLabel: "1.0.0",
      newVersionLabel: "1.0.0",
    });
    expect(rec.bump).toBe("none");
    expect(rec.versionCheck).toBe("unchanged");
  });

  it("avoids false insufficient warnings for prerelease and non-semver labels", () => {
    const pre = recommendSemver({
      summary: { breaking: 1, risky: 0, unanalysed: 0, safe: 0 },
      changes: [],
      oldVersionLabel: "1.0.0-alpha.1",
      newVersionLabel: "1.0.0-beta.1",
    });
    expect(pre.bump).toBe("major");
    expect(pre.versionCheck).toBe("prerelease_review");
    expect(pre.status).not.toBe("insufficient");

    const nonSemver = recommendSemver({
      summary: { breaking: 1, risky: 0, unanalysed: 0, safe: 0 },
      changes: [],
      oldVersionLabel: "v1",
      newVersionLabel: "v2",
    });
    expect(nonSemver.bump).toBe("major");
    expect(nonSemver.suggestedVersion).toBeNull();
    expect(nonSemver.versionCheck).toBe("not_applicable");
    expect(nonSemver.status).toBe("advisory");
  });

  it("renders Semantic version recommendation section in Markdown export", () => {
    const md = renderReport({
      comparison: {
        _id: "66a1f0c2e4b0a1b2c3d4e5f6",
        apiName: "orders",
        oldVersionLabel: "1.0.0",
        newVersionLabel: "1.0.1",
        verdict: "Breaking",
        engineVersion: "1.5.0",
        createdAt: new Date("2026-12-12T00:00:00Z"),
        summary: { breaking: 1, risky: 0, unanalysed: 0, safe: 0 },
        notAnalysed: [],
      },
      changes: [],
    });
    expect(md).toContain("## Semantic version recommendation");
    expect(md).toContain("**major**");
    expect(md).toContain("`2.0.0`");
  });
});

describe("docker-compose.yml configuration validation", () => {
  it("parses cleanly, keeps mongo internal, binds client to localhost only, and sets TRUST_PROXY=1", () => {
    const raw = readFileSync(path.join(repoRoot, "docker-compose.yml"), "utf8");
    const compose = parseYaml(raw);

    expect(compose.services.mongo).toBeDefined();
    expect(compose.services.mongo.ports).toBeUndefined();
    expect(compose.services.mongo.healthcheck).toBeDefined();

    expect(compose.services.server.environment.HOST).toBe("0.0.0.0");
    expect(compose.services.server.environment.TRUST_PROXY).toBe("1");
    expect(compose.services.server.depends_on.mongo.condition).toBe("service_healthy");

    expect(compose.services.client.ports).toEqual(["127.0.0.1:8080:80"]);
    expect(compose.services.client.depends_on.server.condition).toBe("service_healthy");
    expect(compose.volumes.specdiff_mongo_data).toBeDefined();
  });
});
