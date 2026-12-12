import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import ReportPage from "../pages/ReportPage.jsx";

describe("pending comparison auto-refresh (CodeZero finding 7)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("polls a pending comparison until it completes", async () => {
    let calls = 0;
    const baseRecord = {
      id: "65f1a2b3c4d5e6f708192021",
      apiName: "orders",
      oldSpecId: "65f1a2b3c4d5e6f708192022",
      newSpecId: "65f1a2b3c4d5e6f708192023",
      oldVersionLabel: "v1",
      newVersionLabel: "v2",
      engineVersion: "1.2.0",
      scope: "Scope note",
      summary: { breaking: 0, risky: 0, unanalysed: 0, safe: 0 },
      notAnalysed: [],
      durationMs: 12,
      failureMessage: null,
      createdAt: "2026-12-12T00:00:00.000Z",
      completedAt: null,
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        const textUrl = String(url);
        if (textUrl.includes("/changes")) {
          return new Response(
            JSON.stringify({ items: [], page: 1, limit: 25, total: 0, totalPages: 1 }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        calls += 1;
        const body =
          calls === 1
            ? { ...baseRecord, status: "pending", verdict: null }
            : {
                ...baseRecord,
                status: "completed",
                verdict: "Identical",
                completedAt: "2026-12-12T00:00:02.000Z",
              };
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/comparisons/65f1a2b3c4d5e6f708192021"]}>
          <Routes>
            <Route path="/comparisons/:id" element={<ReportPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/still running/i)).toBeInTheDocument();
    await waitFor(
      () => {
        expect(screen.getByText(/no differences found by the analysed rules/i)).toBeInTheDocument();
      },
      { timeout: 4000 },
    );
    expect(calls).toBeGreaterThanOrEqual(2);
  });
});
