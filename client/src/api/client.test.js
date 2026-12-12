import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiGet } from "./client.js";

describe("apiGet", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("passes the abort signal through to fetch", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "ok" }) });
    const controller = new AbortController();

    await apiGet("/health", { signal: controller.signal });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/health",
      expect.objectContaining({ signal: controller.signal }),
    );
  });

  it("rethrows an abort instead of reporting a network failure", async () => {
    const abortError = new DOMException("The operation was aborted.", "AbortError");
    fetchMock.mockRejectedValue(abortError);

    await expect(apiGet("/health")).rejects.toBe(abortError);
  });

  it("maps other fetch failures to NETWORK_ERROR", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(apiGet("/health")).rejects.toMatchObject({
      name: "ApiError",
      code: "NETWORK_ERROR",
      status: 0,
    });
  });
});
