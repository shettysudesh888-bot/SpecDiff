import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import DetailPanel from "../components/DetailPanel.jsx";

describe("evidence display", () => {
  it("distinguishes absent evidence and node truncation without a false length claim", () => {
    render(
      <DetailPanel
        change={{
          severity: "breaking",
          ruleId: "SD-B003",
          path: "/a",
          message: "changed",
          suggestion: "review",
          evidence: {
            old: { state: "absent" },
            new: {
              state: "present",
              text: "{",
              truncated: true,
              reason: "node",
              lengthCapped: false,
            },
          },
        }}
        onClose={() => {}}
      />,
    );
    expect(screen.getByLabelText("Before value")).toHaveTextContent("Absent in this version");
    expect(screen.getByText("Evidence was truncated at the node limit.")).toBeInTheDocument();
    expect(screen.queryByText(/1,000,000/)).not.toBeInTheDocument();
  });
});
