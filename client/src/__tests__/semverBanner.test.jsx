import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import ReportPage from "../pages/ReportPage.jsx";

describe("semantic version recommendation banner", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("displays advisory major bump and insufficient increment warning", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (String(url).includes("/changes")) {
          return new Response(
            JSON.stringify({ items: [], page: 1, limit: 25, total: 0, totalPages: 1 }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            id: "65f1a2b3c4d5e6f708192021",
            apiName: "orders",
            oldSpecId: "65f1a2b3c4d5e6f708192022",
            newSpecId: "65f1a2b3c4d5e6f708192023",
            oldVersionLabel: "1.0.0",
            newVersionLabel: "1.0.1",
            engineVersion: "1.5.0",
            scope: "Scope note",
            status: "completed",
            verdict: "Breaking",
            summary: { breaking: 1, risky: 0, unanalysed: 0, safe: 0 },
            semverRecommendation: {
              bump: "major",
              suggestedVersion: "2.0.0",
              status: "insufficient",
              versionCheck: "insufficient",
              reason:
                "1 breaking change(s) detected; recommend a major version increment. Supplied increment (1.0.0 -> 1.0.1) may be insufficient.",
              disclaimer: "Advisory recommendation based on analysed contract rules only.",
            },
            notAnalysed: [],
            durationMs: 10,
            createdAt: "2026-12-12T00:00:00.000Z",
            completedAt: "2026-12-12T00:00:01.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/comparisons/65f1a2b3c4d5e6f708192021"]}>
          <Routes>
            <Route path="/comparisons/:id" element={<ReportPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/semantic version advice: major \(2\.0\.0\)/i)).toBeVisible();
    expect(screen.getByText(/may be insufficient/i)).toBeVisible();
  });
});
