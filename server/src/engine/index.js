import { ENGINE_VERSION, SEVERITIES } from "./constants.js";
import { diffDocuments } from "./diffEngine.js";
import { classifyAll } from "./classify.js";
import { findNotAnalysed } from "./notAnalysed.js";
import { captureEvidence } from "./evidence.js";

/**
 * Compares two validated OpenAPI 3.0 documents. Pure: the same inputs always give the same output,
 * and nothing is read from the database or the network.
 */
export function compareSpecs(oldDoc, newDoc) {
  const started = performance.now();
  const seen = new Set();
  const changes = classifyAll(diffDocuments(oldDoc, newDoc)).filter((change) => {
    change.changeKey = JSON.stringify([
      change.path ?? "",
      change.method ?? "",
      change.direction ?? "",
      (change.location ?? "").replace(/^#/, ""),
      change.ruleId,
      change.keyword ?? "",
    ]);
    const identity = JSON.stringify([
      change.changeKey,
      change.kind,
      change.message,
      change.oldValue,
      change.newValue,
    ]);
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
  const evidenceBudget = { remaining: 2_000_000 };
  for (const change of changes) {
    if (change.evidenceValues) {
      change.evidence = {
        old: captureEvidence(change.evidenceValues.old, evidenceBudget),
        new: captureEvidence(change.evidenceValues.new, evidenceBudget),
      };
      change.oldValue = evidenceValue(change.evidence.old);
      change.newValue = evidenceValue(change.evidence.new);
      delete change.evidenceValues;
    } else {
      const unavailable = { state: "unavailable", reason: "Evidence not captured for this change" };
      change.evidence = { old: unavailable, new: unavailable };
    }
  }
  const summary = Object.fromEntries(SEVERITIES.map((severity) => [severity, 0]));
  for (const change of changes) {
    summary[change.severity] += 1;
  }
  return {
    engineVersion: ENGINE_VERSION,
    changes,
    summary,
    verdict: verdictFor(summary),
    notAnalysed: [...new Set([...findNotAnalysed(oldDoc), ...findNotAnalysed(newDoc)])],
    unmatchedCount: changes.filter((change) => change.unmatched).length,
    durationMs: Math.round(performance.now() - started),
  };
}

function evidenceValue(evidence) {
  if (evidence.state === "absent") return "(absent)";
  if (evidence.state === "unavailable") return "(not recorded)";
  return evidence.text;
}

/**
 * Release verdict. Breaking wins over everything else. Unanalysed items mean a person must look,
 * so they outrank risky changes. An empty result is Identical.
 */
export function verdictFor(summary) {
  const total = SEVERITIES.reduce((sum, severity) => sum + summary[severity], 0);
  if (total === 0) {
    return "Identical";
  }
  if (summary.breaking > 0) {
    return "Breaking";
  }
  if (summary.unanalysed > 0) {
    return "Needs review";
  }
  if (summary.risky > 0) {
    return "Compatible with risks";
  }
  return "Compatible";
}
