import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { Change } from "../models/Change.js";
import { Comparison } from "../models/Comparison.js";
import { Spec } from "../models/Spec.js";
import { compareSpecs } from "../engine/index.js";
import { ENGINE_VERSION, verdictScope } from "../engine/constants.js";
import { recommendSemver } from "../engine/semverAdvice.js";
import { RULE_BY_ID } from "../engine/rules.js";
import { AppError } from "../utils/errors.js";
import { pageInfo, pageWindow } from "../utils/pagination.js";
import { redactSecrets } from "../utils/redact.js";
import { escapeRegex } from "../utils/regex.js";
import { truncate } from "../engine/util.js";
import { ensureDatabase } from "../middleware/requireDatabase.js";

const BATCH_SIZE = 500;
/** A pending run older than this is treated as abandoned, for example after a crash. */
const STALE_PENDING_MS = 10 * 60 * 1000;
/** Safe public message stored and returned for failed comparisons; raw errors stay in server logs. */
const PUBLIC_FAILURE_MESSAGE = "The comparison failed. Run it again.";

/**
 * Runs a comparison for two specs, or returns the stored one. Write order keeps every visible
 * comparison complete: pending, then changes in batches, then completed with its summary.
 * A failed write removes the changes and marks the comparison failed.
 */
export async function runComparison({ oldSpecId, newSpecId, oldVersionLabel, newVersionLabel }) {
  ensureDatabase();
  const [oldSpec, newSpec] = await Promise.all([
    Spec.findById(oldSpecId),
    Spec.findById(newSpecId),
  ]);
  if (!oldSpec || !newSpec) {
    throw new AppError(404, "NOT_FOUND", "One or both specs were not found.");
  }
  if (oldSpec.apiName !== newSpec.apiName) {
    throw new AppError(
      422,
      "API_NAME_MISMATCH",
      `The specs belong to different APIs (${oldSpec.apiName} and ${newSpec.apiName}). Choose two versions of the same API.`,
      [],
    );
  }

  const resolvedOldLabel = oldVersionLabel ?? oldSpec.versionLabel;
  const resolvedNewLabel = newVersionLabel ?? newSpec.versionLabel;

  const existing = await Comparison.findOne({
    oldSpecId,
    newSpecId,
    engineVersion: ENGINE_VERSION,
    oldVersionLabel: resolvedOldLabel,
    newVersionLabel: resolvedNewLabel,
  });
  if (existing) {
    if (existing.status === "completed") {
      return { comparison: existing, created: false };
    }
    const token = randomUUID();
    const staleBefore = new Date(Date.now() - STALE_PENDING_MS);
    const claimed = await Comparison.findOneAndUpdate(
      {
        _id: existing._id,
        $or: [
          { status: "failed" },
          { status: "pending", updatedAt: mongoose.trusted({ $lt: staleBefore }) },
        ],
      },
      {
        $set: {
          status: "pending",
          failureMessage: null,
          runToken: token,
          oldVersionLabel: resolvedOldLabel,
          newVersionLabel: resolvedNewLabel,
        },
      },
      { returnDocument: "after" },
    );
    if (!claimed) {
      throw new AppError(
        409,
        "COMPARISON_IN_PROGRESS",
        "This comparison is already running. Try again shortly.",
        [],
      );
    }
    return { comparison: await execute(claimed, oldSpec, newSpec, token), created: true };
  }

  const token = randomUUID();
  let comparison;
  try {
    comparison = await Comparison.create({
      apiName: oldSpec.apiName,
      oldSpecId,
      newSpecId,
      oldVersionLabel: resolvedOldLabel,
      newVersionLabel: resolvedNewLabel,
      engineVersion: ENGINE_VERSION,
      status: "pending",
      runToken: token,
    });
  } catch (error) {
    if (error?.code === 11000) {
      const samePair = await Comparison.findOne({
        oldSpecId,
        newSpecId,
        engineVersion: ENGINE_VERSION,
      }).lean();
      if (
        samePair &&
        (samePair.oldVersionLabel !== resolvedOldLabel ||
          samePair.newVersionLabel !== resolvedNewLabel)
      ) {
        throw new AppError(
          409,
          "COMPARISON_LABEL_CONFLICT",
          "A comparison for these specs already exists with different version labels under a legacy database index.",
          [],
        );
      }
      throw new AppError(
        409,
        "COMPARISON_IN_PROGRESS",
        "This comparison was just started. Try again shortly.",
        [],
      );
    }
    throw error;
  }
  return { comparison: await execute(comparison, oldSpec, newSpec, token), created: true };
}

async function execute(comparison, oldSpec, newSpec, runToken) {
  const started = Date.now();
  try {
    const result = compareSpecs(JSON.parse(oldSpec.documentJson), JSON.parse(newSpec.documentJson));
    if (result.unmatchedCount > 0) {
      console.warn(
        `Comparison ${comparison._id}: ${result.unmatchedCount} difference(s) matched no rule and were reported as SD-U000.`,
      );
    }
    const stillOwner = await Comparison.exists({
      _id: comparison._id,
      status: "pending",
      runToken,
    });
    if (!stillOwner) {
      throw new AppError(
        409,
        "COMPARISON_IN_PROGRESS",
        "This comparison run was superseded by another worker.",
        [],
      );
    }
    const documents = result.changes.map((change) => ({
      comparisonId: comparison._id,
      runToken,
      severity: change.severity,
      severityRank: { breaking: 0, risky: 1, unanalysed: 2, safe: 3 }[change.severity],
      ruleId: change.ruleId,
      keyword: change.keyword ?? "",
      changeKey: change.changeKey,
      category: change.category,
      method: change.method,
      path: truncate(change.path),
      location: truncate(change.location ?? ""),
      oldValue: change.evidence ? change.oldValue : truncate(change.oldValue ?? ""),
      newValue: change.evidence ? change.newValue : truncate(change.newValue ?? ""),
      evidence: change.evidence,
      evidenceTruncated: Boolean(
        change.evidence?.old?.truncated || change.evidence?.new?.truncated,
      ),
      message: truncate(change.message),
      suggestion: truncate(change.suggestion),
    }));
    for (let offset = 0; offset < documents.length; offset += BATCH_SIZE) {
      await Change.insertMany(documents.slice(offset, offset + BATCH_SIZE), { ordered: true });
    }
    const semverRecommendation = recommendSemver({
      summary: result.summary,
      changes: result.changes,
      oldVersionLabel: comparison.oldVersionLabel,
      newVersionLabel: comparison.newVersionLabel,
    });
    const completed = await Comparison.findOneAndUpdate(
      { _id: comparison._id, status: "pending", runToken },
      {
        $set: {
          status: "completed",
          summary: result.summary,
          verdict: result.verdict,
          notAnalysed: result.notAnalysed,
          durationMs: Date.now() - started,
          publishedRunToken: runToken,
          semverRecommendation,
          runToken: null,
        },
      },
      { returnDocument: "after" },
    );
    if (!completed) {
      // This worker lost ownership; remove only its own staged rows.
      await Change.deleteMany({ comparisonId: comparison._id, runToken }).catch(() => {});
      throw new AppError(
        409,
        "COMPARISON_IN_PROGRESS",
        "This comparison run was superseded by another worker.",
        [],
      );
    }
    // Best-effort cleanup of any orphaned rows from prior failed/superseded runs.
    await Change.deleteMany({
      comparisonId: comparison._id,
      runToken: mongoose.trusted({ $ne: runToken }),
    }).catch(() => {});
    return completed;
  } catch (error) {
    if (error instanceof AppError && error.code === "COMPARISON_IN_PROGRESS") {
      throw error;
    }
    console.error(
      `Comparison ${comparison._id} failed: ${redactSecrets(error?.message ?? "Unknown failure")}`,
    );
    // Clean up only rows written by this run token so we never delete another worker's rows.
    await Change.deleteMany({ comparisonId: comparison._id, runToken }).catch(() => {});
    await Comparison.findOneAndUpdate(
      { _id: comparison._id, status: "pending", runToken },
      {
        $set: {
          status: "failed",
          failureMessage: PUBLIC_FAILURE_MESSAGE,
          runToken: null,
        },
      },
      { returnDocument: "after" },
    ).catch(() => null);
    throw new AppError(500, "COMPARISON_FAILED", PUBLIC_FAILURE_MESSAGE, []);
  }
}

export async function getComparison(id) {
  const comparison = await Comparison.findById(id).lean();
  if (!comparison) {
    throw new AppError(404, "NOT_FOUND", "No comparison with that ID exists.");
  }
  return comparison;
}

/**
 * Loads only persisted change ruleIds when a historical completed safe-only comparison
 * lacks a stored `semverRecommendation`, so Web DTO and Markdown export agree (patch vs minor).
 */
export async function getFallbackAdviceChanges(comparison) {
  if (
    comparison.status !== "completed" ||
    comparison.semverRecommendation ||
    (comparison.summary?.breaking ?? 0) > 0 ||
    (comparison.summary?.risky ?? 0) > 0 ||
    (comparison.summary?.unanalysed ?? 0) > 0 ||
    (comparison.summary?.safe ?? 0) === 0
  ) {
    return [];
  }
  return Change.find(buildChangeScope(comparison)).select("ruleId").lean();
}

export async function listComparisons({ apiName, verdict, q, page, limit }) {
  const filter = apiName ? { apiName } : {};
  if (q) {
    const search = mongoose.trusted({ $regex: escapeRegex(q), $options: "i" });
    if (apiName) filter.$and = [{ apiName }, { apiName: search }];
    else filter.apiName = search;
  }
  if (verdict?.length) {
    const statuses = verdict
      .filter((value) => value === "Pending" || value === "Failed")
      .map((value) => value.toLowerCase());
    const verdicts = verdict.filter((value) => value !== "Pending" && value !== "Failed");
    filter.$or = [];
    if (statuses.length) filter.$or.push({ status: mongoose.trusted({ $in: statuses }) });
    if (verdicts.length) filter.$or.push({ verdict: mongoose.trusted({ $in: verdicts }) });
  }
  const { skip, limit: take } = pageWindow({ page, limit });
  const [items, total] = await Promise.all([
    Comparison.find(filter).sort({ createdAt: -1 }).skip(skip).limit(take).lean(),
    Comparison.countDocuments(filter),
  ]);
  return { items: items.map(toComparisonDto), ...pageInfo({ page, limit, total }) };
}

/**
 * Lists changes for one comparison. Filters are built only from validated values. The text search
 * is case-insensitive and runs over the message and the path, on the server.
 */
function buildChangeScope(comparison) {
  return comparison.publishedRunToken
    ? { comparisonId: comparison._id, runToken: comparison.publishedRunToken }
    : { comparisonId: comparison._id };
}

export async function listChanges(comparisonId, { severity, method, path, q, page, limit }) {
  const comparison = await getComparison(comparisonId);
  if (comparison.status !== "completed") {
    throw new AppError(
      409,
      "COMPARISON_NOT_COMPLETE",
      "Changes are available only after the comparison completes.",
      [],
    );
  }
  const filter = buildChangeScope(comparison);
  if (severity?.length) {
    filter.severity = mongoose.trusted({ $in: severity });
  }
  if (method?.length)
    filter.method = mongoose.trusted({ $in: method.map((value) => value.toLowerCase()) });
  if (path) {
    filter.path = mongoose.trusted({ $regex: `^${escapeRegex(path)}` });
  }
  if (q) {
    const pattern = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ message: pattern }, { path: pattern }];
  }
  const { skip, limit: take } = pageWindow({ page, limit });
  const [items, total] = await Promise.all([
    Change.find(filter).sort({ severityRank: 1, _id: 1 }).skip(skip).limit(take).lean(),
    Change.countDocuments(filter),
  ]);
  return {
    items: items.map(toChangeDto),
    ...pageInfo({ page, limit, total }),
  };
}

/** Every change for a completed comparison, sorted for the report. */
export async function allChanges(comparisonId) {
  const comparison = await getComparison(comparisonId);
  const items = await Change.find(buildChangeScope(comparison))
    .sort({ severityRank: 1, _id: 1 })
    .lean();
  return items.map(toChangeDto);
}

export function toComparisonDto(comparison, fallbackChanges = []) {
  const completed = comparison.status === "completed";
  return {
    id: String(comparison._id),
    apiName: comparison.apiName,
    oldSpecId: String(comparison.oldSpecId),
    newSpecId: String(comparison.newSpecId),
    oldVersionLabel: comparison.oldVersionLabel,
    newVersionLabel: comparison.newVersionLabel,
    engineVersion: comparison.engineVersion,
    scope: verdictScope(comparison.engineVersion),
    status: comparison.status,
    verdict: completed ? (comparison.verdict ?? null) : null,
    summary: completed
      ? {
          breaking: comparison.summary?.breaking ?? 0,
          risky: comparison.summary?.risky ?? 0,
          unanalysed: comparison.summary?.unanalysed ?? 0,
          safe: comparison.summary?.safe ?? 0,
        }
      : { breaking: 0, risky: 0, unanalysed: 0, safe: 0 },
    notAnalysed: completed ? (comparison.notAnalysed ?? []) : [],
    durationMs: completed ? (comparison.durationMs ?? 0) : 0,
    semverRecommendation: completed
      ? (comparison.semverRecommendation ??
        recommendSemver({
          summary: comparison.summary,
          changes: fallbackChanges,
          oldVersionLabel: comparison.oldVersionLabel,
          newVersionLabel: comparison.newVersionLabel,
        }))
      : null,
    failureMessage: comparison.status === "failed" ? PUBLIC_FAILURE_MESSAGE : null,
    createdAt: comparison.createdAt,
    completedAt: completed ? comparison.updatedAt : null,
  };
}

export function toChangeDto(change) {
  const unavailable = { state: "unavailable", reason: "Evidence not recorded by engine 1.0.0" };
  return {
    id: String(change._id),
    severity: change.severity,
    ruleId: change.ruleId,
    ruleTitle: RULE_BY_ID[change.ruleId]?.title ?? "",
    category: change.category,
    method: change.method ?? null,
    path: change.path,
    location: change.location,
    oldValue: change.evidence ? change.oldValue : "(not recorded)",
    newValue: change.evidence ? change.newValue : "(not recorded)",
    evidence: change.evidence ?? { old: unavailable, new: unavailable },
    evidenceTruncated: change.evidenceTruncated ?? false,
    keyword: change.keyword ?? "",
    changeKey: change.changeKey ?? null,
    message: change.message,
    suggestion: change.suggestion,
  };
}
