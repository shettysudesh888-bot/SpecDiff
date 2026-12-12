/**
 * Component and page tests for the report (T-30, T-31, T-32). The API is replaced by a fake fetch,
 * so each test exercises the real page, its filters and its detail panel.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ReportPage from "../pages/ReportPage.jsx";
import HistoryPage from "../pages/HistoryPage.jsx";

const COMPARISON_ID = "66a1f0c2e4b0a1b2c3d4e5f6";

const completed = (overrides = {}) => ({
  id: COMPARISON_ID,
  apiName: "orders",
  oldSpecId: "a",
  newSpecId: "b",
  oldVersionLabel: "v1",
  newVersionLabel: "v2",
  engineVersion: "1.0.0",
  status: "completed",
  verdict: "Breaking",
  summary: { breaking: 1, risky: 1, unanalysed: 0, safe: 1 },
  notAnalysed: [],
  durationMs: 3,
  failureMessage: null,
  createdAt: "2026-12-11T10:00:00.000Z",
  completedAt: "2026-12-11T10:00:01.000Z",
  ...overrides,
});

const change = (id, severity, message, extra = {}) => ({
  id,
  severity,
  ruleId: severity === "breaking" ? "SD-B003" : "SD-S002",
  ruleTitle: "Title",
  category: "parameter",
  method: "GET",
  path: "/orders",
  location: "#/paths/~1orders/get/parameters/0",
  oldValue: "(absent)",
  newValue: "tenantId",
  message,
  suggestion: "Make the change optional.",
  ...extra,
});

/** Fake API. Filters are read from the query string, the same way the real server reads them. */
function fakeApi({ record, items }) {
  return vi.fn(async (url) => {
    const parsed = new URL(url, "http://localhost");
    const json = (body, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    if (parsed.pathname === `/api/comparisons/${COMPARISON_ID}/changes`) {
      const severities = parsed.searchParams.getAll("severity");
      const matching = items.filter(
        (item) => severities.length === 0 || severities.includes(item.severity),
      );
      return json({ items: matching, page: 1, limit: 25, total: matching.length, totalPages: 1 });
    }
    if (parsed.pathname === `/api/comparisons/${COMPARISON_ID}`) {
      return json(record);
    }
    return json({ error: { code: "NOT_FOUND", message: "No route.", details: [] } }, 404);
  });
}

function renderReport(path = `/comparisons/${COMPARISON_ID}`) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/comparisons/:id" element={<ReportPage />} />
          <Route path="/history" element={<p>History page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("report filtering (T-30)", () => {
  it("clicking the Breaking chip shows breaking rows only and marks the chip pressed", async () => {
    const items = [
      change("1", "breaking", "Required query parameter tenantId was added."),
      change("2", "safe", "Optional parameter limit was added."),
    ];
    vi.stubGlobal("fetch", fakeApi({ record: completed(), items }));
    renderReport();

    expect(await screen.findByText("Optional parameter limit was added.")).toBeInTheDocument();
    const chip = screen.getByRole("button", { name: "Breaking" });
    expect(chip).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(chip);

    await waitFor(() =>
      expect(screen.queryByText("Optional parameter limit was added.")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Required query parameter tenantId was added.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Breaking" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

describe("identical specifications (T-31)", () => {
  it("shows the equivalent-specs message when the change list is empty", async () => {
    vi.stubGlobal(
      "fetch",
      fakeApi({
        record: completed({
          verdict: "Identical",
          summary: { breaking: 0, risky: 0, unanalysed: 0, safe: 0 },
        }),
        items: [],
      }),
    );
    renderReport();
    expect(
      await screen.findByText("No differences found by the analysed rules."),
    ).toBeInTheDocument();
  });
});

describe("detail panel with long values (T-32)", () => {
  it("shows the before and after values in scrollable blocks", async () => {
    const longValue = `{"type":"object","properties":{${"x".repeat(400)}}}`;
    const items = [
      change("1", "breaking", "Type changed.", { oldValue: longValue, newValue: "(absent)" }),
    ];
    vi.stubGlobal("fetch", fakeApi({ record: completed(), items }));
    renderReport();

    await userEvent.click(await screen.findByRole("button", { name: /Show details for SD-B003/ }));

    const panel = await screen.findByRole("complementary");
    const before = within(panel).getByLabelText("Before value");
    expect(before.textContent).toBe(longValue);
    expect(before.className).toContain("overflow-auto");
    expect(within(panel).getByText("Title")).toBeInTheDocument();
  });
});

describe("report errors and completion time", () => {
  it("offers a way back to History when the comparison does not exist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: {
                code: "NOT_FOUND",
                message: "No comparison with that ID exists.",
                details: [],
              },
            }),
            { status: 404, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );
    renderReport();
    expect(await screen.findByText("This comparison does not exist.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Back to History" }));
    expect(screen.getByText("History page")).toBeInTheDocument();
  });

  it("shows the completion time once a comparison has completed", async () => {
    vi.stubGlobal("fetch", fakeApi({ record: completed(), items: [] }));
    renderReport();
    expect(await screen.findByText(/Completed/)).toBeInTheDocument();
  });
});

describe("history table", () => {
  it("shows severity counts and a report link for each stored comparison", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              items: [completed()],
              page: 1,
              limit: 25,
              total: 1,
              totalPages: 1,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <HistoryPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Breaking:", { exact: false })).toBeInTheDocument();
    expect(within(table).getByRole("link", { name: /Open report/ })).toHaveAttribute(
      "href",
      `/comparisons/${COMPARISON_ID}`,
    );
  });
});
