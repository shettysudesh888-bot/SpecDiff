export function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1048576) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

export function formatDateTime(value) {
  return new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

export function formatFormat(file) {
  return /\.json$/i.test(file.name) ? "JSON" : "YAML";
}

export const SEVERITY_LABELS = {
  breaking: "Breaking",
  risky: "Risky",
  unanalysed: "Unanalysed",
  safe: "Safe",
};

export const SEVERITY_ORDER = ["breaking", "risky", "unanalysed", "safe"];

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

/** Formats a duration in milliseconds. Returns null when the value is missing. */
export function formatDuration(ms) {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return null;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

/** Engine 1.0.0 did not record change evidence. */
export const LEGACY_ENGINE_VERSIONS = ["1.0.0"];
export const isLegacyEngine = (version) => LEGACY_ENGINE_VERSIONS.includes(version);
