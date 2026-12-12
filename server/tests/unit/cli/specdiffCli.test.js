import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../../../src/cli/runCli.js";
import { ENGINE_VERSION } from "../../../src/engine/constants.js";
import { compareSpecs } from "../../../src/engine/index.js";
import { parseSpecText } from "../../../src/engine/parseSpec.js";

const serverRoot = fileURLToPath(new URL("../../..", import.meta.url));
const sample = (name) => path.join(serverRoot, "samples", name);

function invoke(args) {
  let out = "";
  let err = "";
  return runCli(args, {
    stdout: (chunk) => {
      out += chunk;
    },
    stderr: (chunk) => {
      err += chunk;
    },
  }).then((code) => ({ code, out, err }));
}

describe("SpecDiff standalone CLI", () => {
  const dirs = [];
  const makeTmp = () => {
    const dir = mkdtempSync(path.join(tmpdir(), "specdiff-cli-test-"));
    dirs.push(dir);
    return dir;
  };

  afterEach(() => {
    while (dirs.length) {
      rmSync(dirs.pop(), { recursive: true, force: true });
    }
  });

  it("prints help and version cleanly with exit code 0", async () => {
    const help = await invoke(["--help"]);
    expect(help.code).toBe(0);
    expect(help.out).toContain("SpecDiff CLI");
    expect(help.out).toContain("--fail-on");

    const ver = await invoke(["--version"]);
    expect(ver.code).toBe(0);
    expect(ver.out).toContain(ENGINE_VERSION);
  });

  it("runs all 4 sample scenarios and enforces compatibility policies", async () => {
    const v1 = sample("orders-v1.yaml");

    const brk = await invoke([v1, sample("orders-v2-breaking.yaml"), "--fail-on", "breaking"]);
    expect(brk.code).toBe(1);
    expect(brk.out).toContain("Verdict: Breaking");
    expect(brk.out).toContain("FAIL");

    const brkNone = await invoke([v1, sample("orders-v2-breaking.yaml"), "--fail-on", "none"]);
    expect(brkNone.code).toBe(0);

    const riskyDefault = await invoke([
      v1,
      sample("orders-v2-risky.yaml"),
      "--fail-on",
      "breaking",
    ]);
    expect(riskyDefault.code).toBe(0);
    expect(riskyDefault.out).toContain("Compatible with risks");

    const riskyStrict = await invoke([v1, sample("orders-v2-risky.yaml"), "--fail-on", "risky"]);
    expect(riskyStrict.code).toBe(1);

    const safe = await invoke([v1, sample("orders-v2-safe.yaml"), "--fail-on", "risky"]);
    expect(safe.code).toBe(0);
    expect(safe.out).toContain("Verdict: Compatible");

    const identical = await invoke([v1, v1]);
    expect(identical.code).toBe(0);
    expect(identical.out).toContain("Verdict: Identical");
  });

  it("handles unanalysed findings honestly under --fail-on breaking vs --fail-on unanalysed", async () => {
    const dir = makeTmp();
    const oldPath = path.join(dir, "old.json");
    const newPath = path.join(dir, "new.json");
    writeFileSync(
      oldPath,
      JSON.stringify({
        openapi: "3.0.3",
        info: { title: "S", version: "1" },
        servers: [{ url: "https://a.example.com" }],
        paths: {},
      }),
    );
    writeFileSync(
      newPath,
      JSON.stringify({
        openapi: "3.0.3",
        info: { title: "S", version: "1" },
        servers: [{ url: "https://b.example.com" }],
        paths: {},
      }),
    );

    const underBreaking = await invoke([oldPath, newPath, "--fail-on", "breaking"]);
    expect(underBreaking.code).toBe(0);
    expect(underBreaking.out).toContain("Verdict: Needs review");
    expect(underBreaking.out).toContain("not proven compatible");

    const underUnanalysed = await invoke([oldPath, newPath, "--fail-on", "unanalysed"]);
    expect(underUnanalysed.code).toBe(1);
  });

  it("supports text, json, and markdown formats and writes --output files deterministically", async () => {
    const dir = makeTmp();
    const mdOut = path.join(dir, "report.md");
    const jsonOut = path.join(dir, "report.json");

    const mdRun = await invoke([
      sample("orders-v1.yaml"),
      sample("orders-v2-breaking.yaml"),
      "--format",
      "markdown",
      "--output",
      mdOut,
    ]);
    expect(mdRun.code).toBe(1);
    expect(readFileSync(mdOut, "utf8")).toBe(mdRun.out);
    expect(mdRun.out).toContain(`Engine version: ${ENGINE_VERSION}`);
    expect(mdRun.out).toContain("## Breaking changes");

    const json1 = await invoke([
      sample("orders-v1.yaml"),
      sample("orders-v2-breaking.yaml"),
      "--format",
      "json",
      "--output",
      jsonOut,
    ]);
    const json2 = await invoke([
      sample("orders-v1.yaml"),
      sample("orders-v2-breaking.yaml"),
      "--format",
      "json",
    ]);
    expect(json1.out).toBe(json2.out);
    expect(readFileSync(jsonOut, "utf8")).toBe(json1.out);

    // Consistency with direct engine compareSpecs()
    const parsedCli = JSON.parse(json1.out);
    const engineResult = compareSpecs(
      parseSpecText(readFileSync(sample("orders-v1.yaml"), "utf8")).doc,
      parseSpecText(readFileSync(sample("orders-v2-breaking.yaml"), "utf8")).doc,
    );
    expect(parsedCli.engineVersion).toBe(engineResult.engineVersion);
    expect(parsedCli.verdict).toBe(engineResult.verdict);
    expect(parsedCli.summary).toEqual(engineResult.summary);
    expect(parsedCli.changes).toHaveLength(engineResult.changes.length);
  });

  it("exits with code 2 on invalid arguments, missing/malformed/oversized/external-ref specs, and bad output paths", async () => {
    const dir = makeTmp();
    const malformed = path.join(dir, "bad.yaml");
    const extRef = path.join(dir, "ext.json");
    const oas31 = path.join(dir, "oas31.json");
    const v1 = sample("orders-v1.yaml");
    writeFileSync(malformed, "openapi: 3.0.3\ninfo: [broken");
    writeFileSync(
      extRef,
      JSON.stringify({
        openapi: "3.0.3",
        info: { title: "T", version: "1" },
        paths: {
          "/a": {
            get: {
              responses: {
                200: {
                  description: "ok",
                  content: {
                    "application/json": { schema: { $ref: "https://evil.example.com/s.json" } },
                  },
                },
              },
            },
          },
        },
      }),
    );
    writeFileSync(
      oas31,
      JSON.stringify({ openapi: "3.1.0", info: { title: "T", version: "1" }, paths: {} }),
    );

    expect((await invoke([])).code).toBe(2);
    expect((await invoke(["--bogus-flag"])).code).toBe(2);
    expect((await invoke([v1, v1, "--format", "xml"])).code).toBe(2);
    expect((await invoke([v1, v1, "--fail-on", "bogus"])).code).toBe(2);
    expect((await invoke([path.join(dir, "missing.yaml"), v1])).code).toBe(2);
    expect((await invoke([malformed, v1])).code).toBe(2);
    expect((await invoke([extRef, v1])).code).toBe(2);
    expect((await invoke([oas31, v1])).code).toBe(2);
    expect((await invoke([v1, v1, "--max-bytes", "50"])).code).toBe(2);
    expect((await invoke([v1, v1, "--output", path.join(dir, "no-such-dir", "out.md")])).code).toBe(
      2,
    );
  });

  it("executes as a standalone Node subprocess without MongoDB or Express", () => {
    const res = spawnSync(
      process.execPath,
      [
        path.join(serverRoot, "bin", "specdiff.js"),
        sample("orders-v1.yaml"),
        sample("orders-v2-breaking.yaml"),
        "--format",
        "text",
        "--fail-on",
        "breaking",
      ],
      { encoding: "utf8", env: { PATH: process.env.PATH } },
    );
    expect(res.status).toBe(1);
    expect(res.stdout).toContain("Verdict: Breaking");
    expect(res.stdout).toContain(`SpecDiff v${ENGINE_VERSION}`);
  });
});
