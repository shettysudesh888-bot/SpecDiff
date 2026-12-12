import { SEVERITY_ORDER } from "./format.js";

/** Filters kept in the URL so a filtered view can be shared or reloaded. */
export function readFilters(searchParams) {
  const severities = searchParams
    .getAll("severity")
    .filter((value) => SEVERITY_ORDER.includes(value));
  return {
    severity: [...new Set(severities)],
    path: searchParams.get("path") ?? "",
    q: searchParams.get("q") ?? "",
    page: Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1),
  };
}

export function writeFilters(filters) {
  const params = new URLSearchParams();
  filters.severity.forEach((value) => params.append("severity", value));
  if (filters.path) {
    params.set("path", filters.path);
  }
  if (filters.q) {
    params.set("q", filters.q);
  }
  if (filters.page > 1) {
    params.set("page", String(filters.page));
  }
  return params;
}

export function toggleSeverity(severities, value) {
  return severities.includes(value)
    ? severities.filter((item) => item !== value)
    : [...severities, value];
}

/** The method filter is kept in the URL next to the other filters. */
export function readMethod(searchParams) {
  const value = (searchParams.get("method") ?? "").toUpperCase();
  return ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(value) ? value : "";
}

export function withMethod(params, method) {
  const next = new URLSearchParams(params);
  if (method) next.set("method", method);
  else next.delete("method");
  return next;
}
