import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import App from "../App.jsx";
import ComparePage from "../pages/ComparePage.jsx";
import HistoryPage from "../pages/HistoryPage.jsx";
import ReportPage from "../pages/ReportPage.jsx";

const ID = "66a1f0c2e4b0a1b2c3d4e5f6";
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const record = (overrides = {}) => ({
  id: ID,
  apiName: "orders",
  oldSpecId: "a",
  newSpecId: "b",
  oldVersionLabel: "v1",
  newVersionLabel: "v2",
  engineVersion: "1.1.0",
  status: "completed",
  verdict: "Breaking",
  summary: { breaking: 1, risky: 0, unanalysed: 0, safe: 0 },
  notAnalysed: [],
  durationMs: 12,
  createdAt: "2026-12-11T10:00:00.000Z",
  completedAt: "2026-12-11T10:00:01.000Z",
  ...overrides,
});

const changeItem = {
  id: "1",
  severity: "breaking",
  ruleId: "SD-B003",
  method: "GET",
  path: "/orders",
  message: "Required query parameter tenantId was added.",
  suggestion: "Make it optional.",
};

function renderWithRoutes(ui, path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("report page", () => {
  function stubReport(rec) {
    const fetchMock = vi.fn(async (url, init = {}) => {
      const parsed = new URL(url, "http://localhost");
      if (init.method === "POST" && parsed.pathname === "/api/comparisons") {
        return json({ id: "77b2" }, 201);
      }
      if (parsed.pathname === `/api/comparisons/${ID}/changes`) {
        return json({ items: [changeItem], page: 1, limit: 25, total: 1, totalPages: 1 });
      }
      if (parsed.pathname === `/api/comparisons/${ID}`) return json(rec);
      return json({ error: { code: "NOT_FOUND", message: "No route." } }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }
  const routes = (
    <Routes>
      <Route path="/comparisons/:id" element={<ReportPage />} />
    </Routes>
  );

  it("shows the verdict, engine and duration from the stored record", async () => {
    stubReport(record());
    renderWithRoutes(routes, `/comparisons/${ID}`);
    expect(await screen.findByText("Verdict: Breaking")).toBeInTheDocument();
    const verdict = screen.getByRole("region", { name: "Verdict explanation" });
    expect(within(verdict).getByText("v1.1.0")).toBeInTheDocument();
    expect(within(verdict).getByText("12 ms")).toBeInTheDocument();
    expect(screen.queryByText("Earlier engine report")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download Markdown report" })).toHaveAttribute(
      "href",
      `/api/comparisons/${ID}/report.md`,
    );
  });

  it("sends the method filter to the API, including one read from the URL", async () => {
    const fetchMock = stubReport(record());
    renderWithRoutes(routes, `/comparisons/${ID}?method=POST`);
    await screen.findByText(changeItem.message);
    const changeCalls = () =>
      fetchMock.mock.calls.map(([url]) => url).filter((url) => url.includes("/changes"));
    expect(changeCalls()[0]).toContain("method=POST");
    expect(screen.getByLabelText("Method")).toHaveValue("POST");

    await userEvent.selectOptions(screen.getByLabelText("Method"), "GET");
    await waitFor(() => expect(changeCalls().at(-1)).toContain("method=GET"));
  });

  it("opens the evidence inspector beside the table", async () => {
    stubReport(record());
    renderWithRoutes(routes, `/comparisons/${ID}`);
    await userEvent.click(await screen.findByRole("button", { name: /Show details for SD-B003/ }));
    const panel = await screen.findByRole("complementary");
    expect(within(panel).getByText("Make it optional.")).toBeInTheDocument();
  });

  it("reruns an earlier-engine report with the same stored specs", async () => {
    const fetchMock = stubReport(record({ engineVersion: "1.0.0" }));
    renderWithRoutes(routes, `/comparisons/${ID}`);
    await userEvent.click(await screen.findByRole("button", { name: "Run comparison again" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/comparisons",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            oldSpecId: "a",
            newSpecId: "b",
            oldVersionLabel: "v1",
            newVersionLabel: "v2",
          }),
        }),
      ),
    );
  });

  it("explains a failed comparison", async () => {
    stubReport(record({ status: "failed", verdict: null }));
    renderWithRoutes(routes, `/comparisons/${ID}`);
    expect(await screen.findByText("The comparison failed.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Compare" })).toHaveAttribute("href", "/");
  });
});

describe("history page", () => {
  it("sends the verdict filter and shows pending rows without counts", async () => {
    const fetchMock = vi.fn(async () =>
      json({
        items: [record({ status: "pending", verdict: null })],
        page: 1,
        limit: 25,
        total: 1,
        totalPages: 1,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderWithRoutes(<HistoryPage />, "/history");
    const table = await screen.findByRole("table");
    expect(within(table).getByText("pending")).toBeInTheDocument();
    expect(within(table).getAllByText("-")).toHaveLength(4);

    await userEvent.selectOptions(screen.getByLabelText("Verdict"), "Breaking");
    await waitFor(() => expect(fetchMock.mock.calls.at(-1)[0]).toContain("verdict=Breaking"));
  });

  it("shows an empty state with a way to start a comparison", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ items: [], page: 1, limit: 25, total: 0, totalPages: 0 })),
    );
    renderWithRoutes(<HistoryPage />, "/history");
    expect(await screen.findByText("No comparisons yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Compare specs" })).toHaveAttribute("href", "/");
  });

  it("marks earlier-engine rows", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({
          items: [record({ engineVersion: "1.0.0" })],
          page: 1,
          limit: 25,
          total: 1,
          totalPages: 1,
        }),
      ),
    );
    renderWithRoutes(<HistoryPage />, "/history");
    expect(await screen.findByText("Earlier")).toBeInTheDocument();
  });
});

describe("compare page", () => {
  it("shows the four sample scenarios once the API lists samples", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ items: ["orders-v1", "orders-v2-breaking"] })),
    );
    renderWithRoutes(<ComparePage />, "/");
    const buttons = await screen.findAllByRole("button", { name: "Load and compare" });
    expect(buttons).toHaveLength(4);
    for (const name of ["Breaking", "Risky", "Safe", "Identical"]) {
      expect(screen.getByRole("heading", { name, exact: true })).toBeInTheDocument();
    }
  });

  it("says when samples are unavailable instead of showing dead buttons", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ error: { code: "X", message: "down" } }, 500)),
    );
    renderWithRoutes(<ComparePage />, "/");
    expect(await screen.findByText("Samples unavailable.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load and compare" })).not.toBeInTheDocument();
  });

  it("keeps Compare disabled until both files share an API name", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ items: [] })),
    );
    renderWithRoutes(<ComparePage />, "/");
    const compare = screen.getByRole("button", { name: "Compare specs" });
    expect(compare).toBeDisabled();
    expect(screen.getByText("Add both files")).toBeInTheDocument();

    await userEvent.upload(
      screen.getByLabelText("Baseline (old) specification file"),
      new File(["openapi: 3.0.3"], "orders.yaml"),
    );
    await userEvent.upload(
      screen.getByLabelText("Candidate (new) specification file"),
      new File(["openapi: 3.0.3"], "billing.yaml"),
    );
    expect(
      await screen.findByText("Both versions must use the same API name."),
    ).toBeInTheDocument();
    expect(compare).toBeDisabled();

    const [, newName] = screen.getAllByLabelText("API name");
    await userEvent.clear(newName);
    await userEvent.type(newName, "orders");
    expect(screen.getByText("Ready to compare")).toBeInTheDocument();
    expect(compare).toBeEnabled();
  });

  it("marks Upload as the current step", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ items: [] })),
    );
    renderWithRoutes(<ComparePage />, "/");
    const steps = screen.getByRole("list", { name: "Comparison steps" });
    expect(within(steps).getByText("Upload").closest("[aria-current]")).toHaveAttribute(
      "aria-current",
      "step",
    );
  });
});

describe("application shell", () => {
  it("shows a not-found page with a route back to Compare", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ status: "ok" })),
    );
    renderWithRoutes(<App />, "/nowhere");
    expect(screen.getByText("That page does not exist.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Compare" })).toHaveAttribute("href", "/");
  });

  it("reports the database state given by the health check", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ status: "ok", database: "connected" })),
    );
    renderWithRoutes(<App />, "/nowhere");
    expect(await screen.findByText("API connected")).toBeInTheDocument();
    expect(screen.getByText(/Database: connected/)).toBeInTheDocument();
  });

  it("shows breadcrumbs for a report", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
    renderWithRoutes(<App />, `/comparisons/${ID}`);
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "History" })).toHaveAttribute(
      "href",
      "/history",
    );
    expect(within(crumbs).getByText("Comparison report")).toHaveAttribute("aria-current", "page");
  });
});
