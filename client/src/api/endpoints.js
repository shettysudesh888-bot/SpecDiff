import { apiGet, apiPostJson, uploadForm } from "./client.js";

/** Builds a query string, skipping empty values and repeating array values (for severity). */
export function toQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => search.append(key, item));
    } else {
      search.set(key, String(value));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const getHealth = (options) => apiGet("/health", options);

export function uploadSpec({ file, apiName, versionLabel, onProgress, signal }) {
  const form = new FormData();
  form.append("apiName", apiName);
  form.append("versionLabel", versionLabel);
  form.append("spec", file, file.name);
  return uploadForm("/specs", form, { onProgress, signal });
}

export const createComparison = (
  { oldSpecId, newSpecId, oldVersionLabel, newVersionLabel },
  options,
) =>
  apiPostJson(
    "/comparisons",
    {
      oldSpecId,
      newSpecId,
      ...(oldVersionLabel ? { oldVersionLabel } : {}),
      ...(newVersionLabel ? { newVersionLabel } : {}),
    },
    options,
  );

export const getComparison = (id, options) => apiGet(`/comparisons/${id}`, options);

export const listComparisons = ({ page, limit, apiName, verdict, q } = {}, options) =>
  apiGet(`/comparisons${toQuery({ page, limit, apiName, verdict, q })}`, options);

export const listChanges = (id, { severity, method, path, q, page, limit } = {}, options) =>
  apiGet(
    `/comparisons/${id}/changes${toQuery({ severity, method, path, q, page, limit })}`,
    options,
  );

export const reportUrl = (id) => `/api/comparisons/${id}/report.md`;

export const listSamples = (options) => apiGet("/samples", options);

/** Fetches a built-in sample as text. */
export async function fetchSampleText(name, { signal } = {}) {
  const response = await fetch(`/api/samples/${encodeURIComponent(name)}`, { signal });
  if (!response.ok) {
    throw new Error(`The sample ${name} could not be loaded.`);
  }
  return response.text();
}
