import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ENGINE_VERSION, SEVERITIES, verdictScope } from "../engine/constants.js";
import { compareSpecs } from "../engine/index.js";
import { parseSpecText } from "../engine/parseSpec.js";
import { assertNoExternalRefs } from "../engine/refGuard.js";
import { renderReport } from "../engine/reportMarkdown.js";
import { recommendSemver } from "../engine/semverAdvice.js";
import { validateSpec } from "../engine/validateSpec.js";
import { AppError } from "../utils/errors.js";

const DEFAULT_MAX_BYTES = 1048576;
const VALID_FORMATS = new Set(["text", "json", "markdown"]);
const VALID_POLICIES = new Set(["breaking", "unanalysed", "risky", "none"]);

export const HELP_TEXT = `SpecDiff CLI — deterministic OpenAPI 3.0 contract comparison (Engine ${ENGINE_VERSION})

Usage:
  specdiff <baseline> <candidate> [options]

Options:
  -f, --format <format>     Output format: text, json, markdown (default: text)
  -p, --fail-on <policy>    Failure policy: breaking, unanalysed, risky, none (default: breaking)
  -o, --output <file>       Write formatted output to a file
      --max-bytes <bytes>   Maximum spec file size in bytes (default: ${DEFAULT_MAX_BYTES})
  -v, --version             Print SpecDiff CLI and engine version
  -h, --help                Show this help message

Failure policies (--fail-on):
  breaking     Exit 1 if breaking changes > 0 (unanalysed items are still disclosed)
  unanalysed   Exit 1 if breaking > 0 or unanalysed > 0
  risky        Exit 1 if breaking > 0, unanalysed > 0, or risky > 0
  none         Exit 0 whenever comparison succeeds (still exits 2 on invalid input)

Exit codes:
  0  Comparison completed and policy passed
  1  Comparison completed and compatibility policy failed
  2  Invalid arguments, unreadable/oversized file, or invalid OpenAPI 3.0 specification
`;

/** Evaluates whether a comparison summary satisfies the selected failure policy. */
export function evaluatePolicy(summary, policy) {
  switch (policy) {
    case "breaking":
      return summary.breaking === 0;
    case "unanalysed":
      return summary.breaking === 0 && summary.unanalysed === 0;
    case "risky":
      return summary.breaking === 0 && summary.unanalysed === 0 && summary.risky === 0;
    case "none":
      return true;
    default:
      return false;
  }
}

async function loadAndValidateSpec(filePath, maxBytes) {
  let buffer;
  try {
    buffer = readFileSync(filePath);
  } catch (error) {
    throw new AppError(2, "FILE_READ_ERROR", `Could not read "${filePath}": ${error.message}`, []);
  }
  if (buffer.length === 0) {
    throw new AppError(400, "VALIDATION_FAILED", `Spec file "${filePath}" is empty.`, []);
  }
  if (buffer.length > maxBytes) {
    throw new AppError(
      413,
      "FILE_TOO_LARGE",
      `Spec file "${filePath}" (${buffer.length} bytes) exceeds max-bytes (${maxBytes}).`,
      [],
    );
  }
  const text = buffer.toString("utf8");
  const { format, doc } = parseSpecText(text);
  assertNoExternalRefs(text, doc);
  const { openapiVersion } = await validateSpec(doc);
  return { filePath, format, openapiVersion, doc };
}

function formatTextReport({ baselinePath, candidatePath, result, advice, policy, policyPassed }) {
  const lines = [];
  lines.push(`SpecDiff v${ENGINE_VERSION} — ${baselinePath} -> ${candidatePath}`);
  lines.push(
    `Verdict: ${result.verdict} (policy: --fail-on ${policy} -> ${policyPassed ? "PASS" : "FAIL"})`,
  );
  lines.push(verdictScope(ENGINE_VERSION));
  lines.push("");
  lines.push(
    `Summary: ${SEVERITIES.map((s) => `${s}=${result.summary[s]}`).join(", ")} (total=${result.changes.length})`,
  );
  const suggested = advice.suggestedVersion ? ` (${advice.suggestedVersion})` : "";
  lines.push(`SemVer advice: ${advice.bump}${suggested} — ${advice.reason}`);
  lines.push(`  (${advice.disclaimer})`);
  if (result.summary.unanalysed > 0) {
    lines.push(
      `Notice: ${result.summary.unanalysed} unanalysed change(s) require manual review and are not proven compatible.`,
    );
  }
  if (result.changes.length > 0) {
    lines.push("", "Changes:");
    for (const change of result.changes) {
      const method = change.method ? `${change.method.toUpperCase()} ` : "";
      lines.push(
        `  [${change.severity.toUpperCase()}] ${change.ruleId} ${method}${change.path} — ${change.message}`,
      );
      if (change.suggestion) {
        lines.push(`    Suggestion: ${change.suggestion}`);
      }
    }
  } else {
    lines.push("", "No differences found by the analysed contract rules.");
  }
  if (result.notAnalysed.length > 0) {
    lines.push("", "Not analysed:", ...result.notAnalysed.map((item) => `  - ${item}`));
  }
  return `${lines.join("\n")}\n`;
}

function formatOutput({
  format,
  baselinePath,
  candidatePath,
  result,
  advice,
  policy,
  policyPassed,
  oldVersionLabel,
  newVersionLabel,
}) {
  if (format === "json") {
    return `${JSON.stringify(
      {
        engineVersion: ENGINE_VERSION,
        scope: verdictScope(ENGINE_VERSION),
        baseline: baselinePath,
        candidate: candidatePath,
        verdict: result.verdict,
        policy,
        policyPassed,
        summary: result.summary,
        semverRecommendation: advice,
        notAnalysed: result.notAnalysed,
        changes: result.changes.map((c) => ({
          severity: c.severity,
          ruleId: c.ruleId,
          category: c.category,
          method: c.method,
          path: c.path,
          location: c.location,
          message: c.message,
          suggestion: c.suggestion,
          oldValue: c.oldValue,
          newValue: c.newValue,
          evidence: c.evidence,
        })),
      },
      null,
      2,
    )}\n`;
  }
  if (format === "markdown") {
    const markdown = renderReport({
      comparison: {
        _id: "cli",
        apiName: `${baselinePath} -> ${candidatePath}`,
        oldVersionLabel,
        newVersionLabel,
        verdict: result.verdict,
        engineVersion: ENGINE_VERSION,
        createdAt: new Date(0),
        summary: result.summary,
        semverRecommendation: advice,
        notAnalysed: result.notAnalysed,
      },
      changes: result.changes,
    });
    return `${markdown}\n`;
  }
  return formatTextReport({ baselinePath, candidatePath, result, advice, policy, policyPassed });
}

/**
 * Executes the SpecDiff standalone CLI without MongoDB, Express, or network calls.
 * Returns exit code 0 (pass), 1 (policy violation), or 2 (invalid input / execution failure).
 */
export async function runCli(
  argv,
  {
    stdout = (text) => process.stdout.write(text),
    stderr = (text) => process.stderr.write(text),
  } = {},
) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        format: { type: "string", short: "f", default: "text" },
        "fail-on": { type: "string", short: "p", default: "breaking" },
        output: { type: "string", short: "o" },
        "max-bytes": { type: "string", default: String(DEFAULT_MAX_BYTES) },
        help: { type: "boolean", short: "h", default: false },
        version: { type: "boolean", short: "v", default: false },
      },
    });
  } catch (error) {
    stderr(`Error: ${error.message}\nRun "specdiff --help" for usage.\n`);
    return 2;
  }

  const { values, positionals } = parsed;
  if (values.help) {
    stdout(`${HELP_TEXT}`);
    return 0;
  }
  if (values.version) {
    stdout(`specdiff CLI (engine ${ENGINE_VERSION})\n`);
    return 0;
  }

  const format = values.format.toLowerCase();
  if (!VALID_FORMATS.has(format)) {
    stderr(`Error: Unsupported --format "${values.format}". Expected text, json, or markdown.\n`);
    return 2;
  }
  const policy = values["fail-on"].toLowerCase();
  if (!VALID_POLICIES.has(policy)) {
    stderr(
      `Error: Unsupported --fail-on "${values["fail-on"]}". Expected breaking, unanalysed, risky, or none.\n`,
    );
    return 2;
  }
  const maxBytes = Number(values["max-bytes"]);
  if (!Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > 10485760) {
    stderr(`Error: --max-bytes must be an integer between 1 and 10485760.\n`);
    return 2;
  }
  if (positionals.length !== 2) {
    stderr(
      `Error: Expected exactly 2 positional arguments (<baseline> <candidate>), received ${positionals.length}.\nRun "specdiff --help" for usage.\n`,
    );
    return 2;
  }

  const [baselinePath, candidatePath] = positionals;
  try {
    const [oldSpec, newSpec] = await Promise.all([
      loadAndValidateSpec(baselinePath, maxBytes),
      loadAndValidateSpec(candidatePath, maxBytes),
    ]);
    const result = compareSpecs(oldSpec.doc, newSpec.doc);
    const oldVersionLabel = oldSpec.doc?.info?.version ?? null;
    const newVersionLabel = newSpec.doc?.info?.version ?? null;
    const advice = recommendSemver({
      summary: result.summary,
      changes: result.changes,
      oldVersionLabel,
      newVersionLabel,
    });
    const policyPassed = evaluatePolicy(result.summary, policy);
    const formatted = formatOutput({
      format,
      baselinePath,
      candidatePath,
      result,
      advice,
      policy,
      policyPassed,
      oldVersionLabel,
      newVersionLabel,
    });
    if (values.output) {
      writeFileSync(values.output, formatted, "utf8");
    }
    stdout(formatted);
    return policyPassed ? 0 : 1;
  } catch (error) {
    const details =
      error instanceof AppError && Array.isArray(error.details) && error.details.length > 0
        ? ` (${error.details.join("; ")})`
        : "";
    stderr(`Error: ${error?.message ?? "Unexpected failure"}${details}\n`);
    return 2;
  }
}
