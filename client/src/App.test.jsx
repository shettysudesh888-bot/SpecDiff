import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App.jsx";

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function renderApp(route = "/") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("App shell", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the main navigation links", () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { status: "ok" }));
    renderApp();

    expect(screen.getByRole("link", { name: "Compare" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "History" })).toBeInTheDocument();
  });

  it("reports the API as connected when the health check succeeds", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { status: "ok", database: "connected" }));
    renderApp();

    expect(await screen.findByText("API connected")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/health", expect.any(Object));
  });

  it("reports the API as unavailable when the health check fails", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    renderApp();

    expect(await screen.findByText("API unavailable")).toBeInTheDocument();
  });

  it("reports the API as unavailable when the database is degraded", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(503, { status: "degraded", database: "disconnected" }),
    );
    renderApp();

    expect(await screen.findByText("API unavailable")).toBeInTheDocument();
  });
});
