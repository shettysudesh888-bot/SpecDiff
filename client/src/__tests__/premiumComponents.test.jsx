import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DetailPanel from "../components/DetailPanel.jsx";
import MethodBadge from "../components/MethodBadge.jsx";
import Pagination from "../components/Pagination.jsx";
import SeverityDistribution from "../components/SeverityDistribution.jsx";

const base = {
  id: "1",
  severity: "breaking",
  ruleId: "SD-B010",
  ruleTitle: "Response property removed",
  method: "get",
  path: "/orders/{id}",
  location: "#/paths/~1orders~1{id}/get/responses/200",
  message: "Property status was removed.",
  suggestion: "Keep status until clients migrate.",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("evidence inspector", () => {
  it("shows the migration recommendation, location and a line diff for present evidence", () => {
    render(
      <DetailPanel
        change={{
          ...base,
          evidence: {
            old: { state: "present", text: '{"type":"string"}', truncated: false },
            new: { state: "present", text: '{"type":"integer"}', truncated: false },
          },
        }}
        engineVersion="1.1.0"
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole("heading", { name: "Migration recommendation" })).toBeInTheDocument();
    expect(screen.getByText("Keep status until clients migrate.")).toBeInTheDocument();
    expect(screen.getByText("GET")).toBeInTheDocument();
    expect(screen.getByText(base.location)).toBeInTheDocument();
    const diff = screen.getByRole("region", { name: "Line diff" });
    expect(within(diff).getByText("Removed")).toBeInTheDocument();
    expect(within(diff).getByText("Added")).toBeInTheDocument();
    // Highlighting wraps tokens but keeps the text exact.
    expect(screen.getByLabelText("After value").textContent).toBe('{\n  "type": "integer"\n}');
    expect(screen.getByLabelText("After value").querySelector(".tok-key")).not.toBeNull();
  });

  it("labels null and unavailable evidence and shows the recorded reason", () => {
    render(
      <DetailPanel
        change={{
          ...base,
          evidence: {
            old: { state: "null", text: "null" },
            new: { state: "unavailable", reason: "The value was not stored for this rule." },
          },
        }}
        engineVersion="1.1.0"
        onClose={() => {}}
      />,
    );
    expect(screen.getByText("· Null")).toBeInTheDocument();
    expect(screen.getByLabelText("After value")).toHaveTextContent("Evidence not recorded");
    expect(screen.getByText("The value was not stored for this rule.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Line diff" })).not.toBeInTheDocument();
  });

  it("explains a truncated value by its length and hides the diff", () => {
    render(
      <DetailPanel
        change={{
          ...base,
          evidence: {
            old: { state: "present", text: '{"a":1}', truncated: false },
            new: { state: "present", text: '{"a":', truncated: true, originalLength: 12000 },
          },
        }}
        engineVersion="1.1.0"
        onClose={() => {}}
      />,
    );
    expect(screen.getByText("Showing the first 8,000 of 12000 characters.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Line diff" })).not.toBeInTheDocument();
  });

  it("names an unexpanded $ref", () => {
    render(
      <DetailPanel
        change={{
          ...base,
          evidence: {
            old: { state: "present", text: '{"$ref":"#/components/schemas/Order"}' },
            new: { state: "absent" },
          },
        }}
        engineVersion="1.1.0"
        onClose={() => {}}
      />,
    );
    expect(
      screen.getByText("#/components/schemas/Order", { selector: "code" }),
    ).toBeInTheDocument();
  });

  it("tells the user when an earlier engine did not record evidence", () => {
    render(
      <DetailPanel
        change={{ ...base, oldValue: "status", newValue: null }}
        engineVersion="1.0.0"
        onClose={() => {}}
      />,
    );
    expect(screen.getByText(/Engine 1.0.0 did not record evidence/)).toBeInTheDocument();
  });

  it("copies the raw evidence text and confirms it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(
      <DetailPanel
        change={{
          ...base,
          evidence: { old: { state: "absent" }, new: { state: "present", text: '{"b":2}' } },
        }}
        engineVersion="1.1.0"
        onClose={() => {}}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Copy After value" }));
    expect(writeText).toHaveBeenCalledWith('{"b":2}');
    expect(await screen.findByText("Copied")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy Before value" })).not.toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    const onClose = vi.fn();
    render(<DetailPanel change={base} engineVersion="1.1.0" onClose={onClose} />);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("MethodBadge", () => {
  it("upper-cases the method and shows a dash when there is none", () => {
    const { rerender } = render(<MethodBadge method="delete" />);
    expect(screen.getByText("DELETE")).toBeInTheDocument();
    rerender(<MethodBadge method={null} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});

describe("SeverityDistribution", () => {
  it("lists each severity with its count and share as text", () => {
    render(<SeverityDistribution summary={{ breaking: 1, risky: 1, unanalysed: 0, safe: 2 }} />);
    expect(screen.getByText("4 changes")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Breaking125%");
    expect(items[3]).toHaveTextContent("Safe250%");
  });

  it("handles a comparison with no changes", () => {
    render(<SeverityDistribution summary={{ breaking: 0, risky: 0, unanalysed: 0, safe: 0 }} />);
    expect(screen.getByText("0 changes")).toBeInTheDocument();
    expect(screen.getAllByText("0%")).toHaveLength(4);
  });
});

describe("Pagination", () => {
  it("summarises the range and disables buttons at the ends", async () => {
    const onPage = vi.fn();
    render(<Pagination page={2} pageCount={3} total={60} pageSize={25} onPage={onPage} />);
    expect(screen.getByRole("navigation", { name: "Pagination" })).toHaveTextContent("26–50");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onPage).toHaveBeenCalledWith(3);
  });

  it("disables Previous on the first page", () => {
    render(<Pagination page={1} pageCount={1} total={3} pageSize={25} onPage={() => {}} />);
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});
