import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SeverityBadge from "../components/SeverityBadge.jsx";
import SummaryCards from "../components/SummaryCards.jsx";
import VerdictBadge from "../components/VerdictBadge.jsx";
import DetailPanel from "../components/DetailPanel.jsx";
import Dropzone from "../components/Dropzone.jsx";

describe("SeverityBadge", () => {
  it("shows the severity as text, not only as colour", () => {
    render(<SeverityBadge severity="breaking" />);
    expect(screen.getByText("Breaking")).toBeInTheDocument();
  });
});

describe("VerdictBadge", () => {
  it("renders nothing before a verdict exists", () => {
    const { container } = render(<VerdictBadge verdict={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("names the verdict in text", () => {
    render(<VerdictBadge verdict="Compatible with risks" />);
    expect(screen.getByText("Verdict: Compatible with risks")).toBeInTheDocument();
  });
});

describe("SummaryCards", () => {
  it("reports the counts and toggles a severity when clicked", async () => {
    const onToggle = vi.fn();
    render(
      <SummaryCards
        summary={{ breaking: 3, risky: 1, unanalysed: 0, safe: 8 }}
        selected={[]}
        onToggle={onToggle}
      />,
    );
    const breakingCard = screen.getByRole("button", { name: /breaking changes/i });
    expect(breakingCard).toHaveTextContent("3");
    expect(breakingCard).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(breakingCard);
    expect(onToggle).toHaveBeenCalledWith("breaking");
  });
});

describe("DetailPanel", () => {
  it("shows before and after values and a placeholder for missing ones", () => {
    render(
      <DetailPanel
        change={{
          ruleId: "SD-B003",
          severity: "breaking",
          method: "GET",
          path: "/orders",
          message: "Parameter was removed.",
          suggestion: "Keep the parameter.",
          oldValue: "limit",
          newValue: null,
        }}
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole("heading", { name: "SD-B003" })).toBeInTheDocument();
    expect(screen.getByText("limit")).toBeInTheDocument();
    expect(screen.getByText("(absent)")).toBeInTheDocument();
  });
});

describe("Dropzone", () => {
  it("reports a chosen file and can be cleared", async () => {
    const onFile = vi.fn();
    const onClear = vi.fn();
    const file = new File(["openapi: 3.0.3"], "orders.yaml", { type: "application/x-yaml" });
    const { rerender } = render(
      <Dropzone
        label="Old"
        file={null}
        error={null}
        onFile={onFile}
        onClear={onClear}
        disabled={false}
      />,
    );
    await userEvent.upload(screen.getByLabelText("Old file"), file);
    expect(onFile).toHaveBeenCalledWith(file);

    rerender(
      <Dropzone
        label="Old"
        file={file}
        error={null}
        onFile={onFile}
        onClear={onClear}
        disabled={false}
      />,
    );
    expect(screen.getByText("orders.yaml")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove orders.yaml" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("announces an error message", () => {
    render(
      <Dropzone
        label="Old"
        file={null}
        error="Choose a .json, .yaml or .yml file."
        onFile={() => {}}
        onClear={() => {}}
        disabled={false}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a .json, .yaml or .yml file.");
  });
});

describe("ChangeTable keyboard access", () => {
  it("makes the first cell of each row a button that reports the selection", async () => {
    const { default: ChangeTable } = await import("../components/ChangeTable.jsx");
    const onSelect = vi.fn();
    const item = {
      id: "7",
      severity: "risky",
      ruleId: "SD-R001",
      method: "GET",
      path: "/orders",
      message: "Parameter sort was removed.",
    };
    render(<ChangeTable items={[item]} selectedId={null} onSelect={onSelect} />);
    const button = screen.getByRole("button", { name: /Show details for SD-R001/ });
    expect(button).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(button);
    expect(onSelect).toHaveBeenCalledWith(item);
  });
});
