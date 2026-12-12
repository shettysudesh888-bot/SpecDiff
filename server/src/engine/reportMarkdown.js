import { SEVERITIES, verdictScope } from "./constants.js";
import { recommendSemver } from "./semverAdvice.js";

/** Escapes text for a Markdown table cell: pipes, angle brackets, backticks and line breaks. */
export function escapeCell(value) {
  return String(value ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/`/g, "\\`");
}

/**
 * Builds the downloadable report. Every breaking change appears in its own table, so a reviewer
 * can count them directly (acceptance criterion AC-09).
 */
export function renderReport({ comparison, changes }) {
  const lines = [];
  const breaking = changes.filter((change) => change.severity === "breaking");
  lines.push(`# SpecDiff report: ${escapeCell(comparison.apiName)}`, "");
  lines.push(`- Verdict: **${escapeCell(comparison.verdict)}**`);
  lines.push(`- Engine version: ${escapeCell(comparison.engineVersion)}`);
  lines.push(`- Comparison ID: ${escapeCell(String(comparison._id))}`);
  lines.push(`- Created: ${new Date(comparison.createdAt).toISOString()}`, "");
  lines.push(verdictScope(comparison.engineVersion), "");
  if (
    changes.some(
      (change) =>
        change.evidence?.old?.state === "unavailable" ||
        change.evidence?.new?.state === "unavailable",
    )
  ) {
    lines.push("Some change evidence was not recorded.", "");
  }

  lines.push("## Summary", "", "| Severity | Count |", "| --- | ---: |");
  for (const severity of SEVERITIES) {
    lines.push(`| ${severity} | ${comparison.summary[severity]} |`);
  }
  lines.push("");

  const advice =
    comparison.semverRecommendation ??
    recommendSemver({
      summary: comparison.summary,
      changes,
      oldVersionLabel: comparison.oldVersionLabel,
      newVersionLabel: comparison.newVersionLabel,
    });
  lines.push("## Semantic version recommendation", "");
  lines.push(`- Recommended bump: **${escapeCell(advice.bump)}**`);
  if (advice.suggestedVersion) {
    lines.push(`- Suggested version: \`${escapeCell(advice.suggestedVersion)}\``);
  }
  lines.push(`- Rationale: ${escapeCell(advice.reason)}`);
  lines.push(`- Note: ${escapeCell(advice.disclaimer)}`, "");

  lines.push("## Breaking changes", "");
  if (breaking.length === 0) {
    lines.push("No breaking changes.", "");
  } else {
    lines.push(
      "| Rule | Method | Path | Message | Suggestion |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const change of breaking) {
      lines.push(
        `| ${escapeCell(change.ruleId)} | ${escapeCell(change.method ?? "-")} | ${escapeCell(change.path)} | ${escapeCell(change.message)} | ${escapeCell(change.suggestion)} |`,
      );
    }
    lines.push("");
  }

  lines.push("## All changes", "");
  if (changes.length === 0) {
    lines.push("No differences were found by the analysed contract rules.", "");
  } else {
    lines.push("| Severity | Rule | Method | Path | Message |", "| --- | --- | --- | --- | --- |");
    for (const change of changes) {
      lines.push(
        `| ${change.severity} | ${escapeCell(change.ruleId)} | ${escapeCell(change.method ?? "-")} | ${escapeCell(change.path)} | ${escapeCell(change.message)} |`,
      );
    }
    lines.push("");
  }

  lines.push("## Not analysed", "");
  if (comparison.notAnalysed.length === 0) {
    lines.push("No unsupported constructs were detected by the disclosure scan.", "");
  } else {
    lines.push("These constructs are present but were not compared:", "");
    for (const item of comparison.notAnalysed) {
      lines.push(`- ${escapeCell(item)}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
