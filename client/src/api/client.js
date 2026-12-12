/** An error from the API, or a failure to reach it. Mirrors the server's error shape. */
export class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const JSON_HEADERS = { Accept: "application/json" };

/** GET a path under /api. Resolves with the parsed body, or throws. */
export function apiGet(path, { signal } = {}) {
  return request(path, { method: "GET", signal });
}

/** POST a JSON body under /api. */
export function apiPostJson(path, body, { signal } = {}) {
  return request(path, {
    method: "POST",
    signal,
    headers: { ...JSON_HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function request(path, { method, signal, headers = JSON_HEADERS, body }) {
  let response;
  try {
    response = await fetch(`/api${path}`, { method, signal, headers, body });
  } catch (error) {
    // Cancellation is not a network failure. TanStack Query treats an abort as a cancel.
    if (error?.name === "AbortError") {
      throw error;
    }
    throw new ApiError(0, "NETWORK_ERROR", "Could not reach the SpecDiff API.");
  }
  const parsed = await readBody(response);
  if (!response.ok) {
    throw toApiError(response.status, parsed);
  }
  return parsed;
}

/**
 * Uploads a file with FormData and reports progress. XMLHttpRequest is used because fetch does not
 * expose upload progress. Abort signals are honoured.
 */
export function uploadForm(path, formData, { onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api${path}`);
    xhr.setRequestHeader("Accept", "application/json");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      const parsed = parseJsonText(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(parsed);
      } else {
        reject(toApiError(xhr.status, parsed));
      }
    };
    xhr.onerror = () =>
      reject(new ApiError(0, "NETWORK_ERROR", "Could not reach the SpecDiff API."));
    xhr.onabort = () => reject(new DOMException("The upload was cancelled.", "AbortError"));

    if (signal) {
      if (signal.aborted) {
        xhr.abort();
        return;
      }
      signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }
    xhr.send(formData);
  });
}

function parseJsonText(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Reads the JSON body. Returns null for a non-JSON body. Rethrows AbortError. */
async function readBody(response) {
  try {
    return await response.json();
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    return null;
  }
}

function toApiError(status, body) {
  const error = body?.error ?? {};
  return new ApiError(
    status,
    error.code ?? "HTTP_ERROR",
    error.message ?? `The request failed with status ${status}.`,
    error.details ?? [],
  );
}
