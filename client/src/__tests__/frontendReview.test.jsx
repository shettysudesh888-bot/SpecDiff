import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import DetailPanel from "../components/DetailPanel.jsx";
import Dropzone from "../components/Dropzone.jsx";
import ComparePage from "../pages/ComparePage.jsx";
import HistoryPage from "../pages/HistoryPage.jsx";
import ReportPage from "../pages/ReportPage.jsx";

function wrap(ui, initialEntry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/" element={ui} />
          <Route path="/history" element={ui} />
          <Route path="/comparisons/:id" element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const sampleChange = {
  id: "c1",
  severity: "breaking",
  ruleId: "SD-B001",
  ruleTitle: "Operation removed",
  category: "operation",
  method: "delete",
  path: "/orders/{id}",
  location: "#/paths/~1orders~1{id}/delete",
  oldValue: "{}",
  newValue: "(absent)",
  evidence: {
    old: { state: "present", text: '{"delete":true}', truncated: false },
    new: { state: "absent" },
  },
  message: "DELETE /orders/{id} was removed.",
  suggestion: "Keep for one release.",
};

describe("CodeZero frontend review regressions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("finding 1: DetailPanel only uses dialog/modal semantics on mobile viewports", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query) => ({
        matches: query.includes("min-width: 1024px"),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const { unmount } = render(
      <DetailPanel change={sampleChange} engineVersion="1.3.0" onClose={vi.fn()} />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    unmount();

    // Now simulate mobile (< 1024px) with a fresh mount.
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    render(<DetailPanel change={{ ...sampleChange }} engineVersion="1.3.0" onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  it("findings 2 & 3: keeps file error when editing API name and links required feedback", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ items: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    wrap(<ComparePage />, "/");

    const fileInput = screen.getByLabelText("Baseline (old) specification file");
    const badFile = new File(["hello"], "bad.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    expect(await screen.findByText(/choose a \.json, \.yaml or \.yml file/i)).toBeInTheDocument();

    const apiNameInput = document.getElementById("old-api-name");
    await user.clear(apiNameInput);
    await user.tab();

    // File error must still be visible after editing API name.
    expect(screen.getByText(/choose a \.json, \.yaml or \.yml file/i)).toBeInTheDocument();
    // Required feedback must be associated via aria-describedby.
    expect(apiNameInput).toHaveAttribute("aria-invalid", "true");
    const describedBy = apiNameInput.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy)).toHaveTextContent(/enter an api name/i);
  });

  it("finding 4: HistoryPage recovers from an out-of-range page when records exist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ items: [], page: 5, limit: 25, total: 3, totalPages: 1 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    wrap(<HistoryPage />, "/history?page=5");
    expect(await screen.findByText(/out of range|page 5/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /go to page 1|last valid page/i })).toBeVisible();
  });

  it("finding 5: Identical verdict empty state scopes wording to analysed rules", async () => {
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
            oldVersionLabel: "v1",
            newVersionLabel: "v2",
            engineVersion: "1.3.0",
            scope: "Scope note",
            status: "completed",
            verdict: "Identical",
            summary: { breaking: 0, risky: 0, unanalysed: 0, safe: 0 },
            notAnalysed: [],
            durationMs: 1,
            createdAt: "2026-12-12T00:00:00.000Z",
            completedAt: "2026-12-12T00:00:00.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    wrap(<ReportPage />, "/comparisons/65f1a2b3c4d5e6f708192021");
    expect(await screen.findByText(/analysed rules/i)).toBeInTheDocument();
  });

  it("finding 6: historical 1.0.0 rerun preserves version labels and avoids hardcoded 1.1.0", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (url, init) => {
      if (init?.method === "POST") {
        return new Response(
          JSON.stringify({ id: "65f1a2b3c4d5e6f708192099", status: "completed" }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }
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
          newVersionLabel: "1.1.0-rc",
          engineVersion: "1.0.0",
          scope: "Scope note",
          status: "completed",
          verdict: "Compatible",
          summary: { breaking: 0, risky: 0, unanalysed: 0, safe: 0 },
          notAnalysed: [],
          durationMs: 1,
          createdAt: "2026-12-12T00:00:00.000Z",
          completedAt: "2026-12-12T00:00:00.000Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    wrap(<ReportPage />, "/comparisons/65f1a2b3c4d5e6f708192021");
    expect(await screen.findByText(/earlier engine report/i)).toBeInTheDocument();
    expect(screen.queryByText(/engine 1\.1\.0/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /run comparison again/i }));
    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
      expect(postCall).toBeTruthy();
      expect(JSON.parse(postCall[1].body)).toEqual({
        oldSpecId: "65f1a2b3c4d5e6f708192022",
        newSpecId: "65f1a2b3c4d5e6f708192023",
        oldVersionLabel: "1.0.0",
        newVersionLabel: "1.1.0-rc",
      });
    });
  });

  it("finding 8: Dropzone moves focus to Replace button after selecting a file", () => {
    const file = new File(["openapi: 3.0.3"], "orders.yaml", { type: "application/x-yaml" });
    const { rerender } = render(
      <Dropzone label="Baseline" file={null} error={null} onFile={vi.fn()} onClear={vi.fn()} />,
    );
    const input = screen.getByLabelText("Baseline file");
    fireEvent.change(input, { target: { files: [file] } });
    rerender(
      <Dropzone label="Baseline" file={file} error={null} onFile={vi.fn()} onClear={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: /replace/i })).toHaveFocus();
  });
});
