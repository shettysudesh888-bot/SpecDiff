const SEMVER_RE =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

const DISCLAIMER =
  "Advisory recommendation based on analysed contract rules only; verify manually before releasing.";

/** Parses a semantic version label (optional leading 'v'). Returns null if invalid. */
export function parseSemver(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = trimmed.match(SEMVER_RE);
  if (!match) return null;
  return {
    raw: trimmed,
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
  };
}

function formatVersion(v) {
  return `${v.major}.${v.minor}.${v.patch}`;
}

function compareCore(a, b) {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

function nextVersionFor(base, bump) {
  if (!base || bump === "review") return null;
  if (bump === "none") return formatVersion(base);
  if (bump === "major") return `${base.major + 1}.0.0`;
  if (bump === "minor") return `${base.major}.${base.minor + 1}.0`;
  return `${base.major}.${base.minor}.${base.patch + 1}`;
}

/**
 * Evaluates whether the actual increment (oldV -> newV) satisfies the required bump.
 * Returns "insufficient", "sufficient", "unchanged", or "prerelease_review".
 */
function checkIncrement(oldV, newV, bump) {
  if (oldV.prerelease || newV.prerelease) return "prerelease_review";
  if (bump === "review") return "manual_review";
  if (bump === "none") {
    return compareCore(oldV, newV) === 0 ? "unchanged" : "sufficient";
  }
  const core = compareCore(newV, oldV);
  if (bump === "major") {
    return newV.major > oldV.major ? "sufficient" : "insufficient";
  }
  if (bump === "minor") {
    return newV.major > oldV.major || (newV.major === oldV.major && newV.minor > oldV.minor)
      ? "sufficient"
      : "insufficient";
  }
  // patch
  return core > 0 ? "sufficient" : "insufficient";
}

/**
 * Computes an advisory semantic version recommendation from comparison findings.
 * Pure, deterministic, zero external dependencies. Never forces users to supply semver labels.
 */
export function recommendSemver({ summary, changes = [], oldVersionLabel, newVersionLabel }) {
  const counts = {
    breaking: summary?.breaking ?? 0,
    risky: summary?.risky ?? 0,
    unanalysed: summary?.unanalysed ?? 0,
    safe: summary?.safe ?? 0,
  };
  const oldV = parseSemver(oldVersionLabel);
  const newV = parseSemver(newVersionLabel);
  const isPreOne = Boolean(oldV && oldV.major === 0);

  let bump;
  let reason;

  if (counts.breaking > 0) {
    if (isPreOne) {
      bump = "minor";
      reason = `${counts.breaking} breaking change(s) detected on pre-1.0.0 version (${oldV.raw}); SemVer permits breaking changes in minor increments (0.x.y).`;
    } else {
      bump = "major";
      reason = `${counts.breaking} breaking change(s) detected; recommend a major version increment.`;
    }
  } else if (counts.unanalysed > 0 || counts.risky > 0) {
    bump = "review";
    reason = `Found ${counts.unanalysed} unanalysed and ${counts.risky} risky change(s); manual review is required before choosing a version increment.`;
  } else if (counts.safe > 0) {
    const hasChanges = Array.isArray(changes) && changes.length > 0;
    const docsOnly = hasChanges && changes.every((c) => c.ruleId === "SD-S007");
    if (docsOnly) {
      bump = "patch";
      reason = `Only documentation or metadata changes (${counts.safe}) were detected; recommend a patch increment.`;
    } else {
      bump = "minor";
      reason = `${counts.safe} backward-compatible safe change(s) detected; recommend a minor version increment.`;
    }
  } else {
    bump = "none";
    reason = "No differences were found by the analysed rules; no version increment is suggested.";
  }

  const suggestedVersion = oldV && !oldV.prerelease ? nextVersionFor(oldV, bump) : null;

  let versionCheck = "not_applicable";
  let status = bump === "review" ? "review" : bump === "none" ? "none" : "advisory";

  if (oldV && newV) {
    versionCheck = checkIncrement(oldV, newV, bump);
    if (versionCheck === "insufficient") {
      status = "insufficient";
      reason = `${reason} Supplied increment (${oldV.raw} -> ${newV.raw}) may be insufficient.`;
    } else if (versionCheck === "sufficient") {
      status = "aligned";
    }
  }

  return {
    bump,
    suggestedVersion,
    status,
    versionCheck,
    reason,
    disclaimer: DISCLAIMER,
    oldVersion: oldV,
    newVersion: newV,
  };
}
