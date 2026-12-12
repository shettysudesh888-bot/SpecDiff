import { describe, expect, it } from "vitest";
import { escapeCell, renderReport } from "../../../src/engine/reportMarkdown.js";

describe("Markdown export escaping", () => {
  it("escapes pipes, angle brackets, backticks and line breaks in cells", () => {
    const escaped = escapeCell("a | b <script> `code`\nnext");
    expect(escaped).toBe("a \\| b &lt;script&gt; \\`code\\` next");
  });

  it("lists every breaking change in the report (AC-09)", () => {
    const comparison = {
      _id: "66a1f0c2e4b0a1b2c3d4e5f6",
      apiName: "orders",
      verdict: "Breaking",
      engineVersion: "1.0.0",
      createdAt: new Date("2026-12-11T10:00:00Z"),
      summary: { breaking: 2, risky: 0, unanalysed: 0, safe: 0 },
      notAnalysed: [],
    };
    const changes = [
      {
        severity: "breaking",
        ruleId: "SD-B001",
        method: "delete",
        path: "/a|b",
        message: "removed",
        suggestion: "keep it",
      },
      {
        severity: "breaking",
        ruleId: "SD-B003",
        method: "get",
        path: "/c",
        message: "added",
        suggestion: "optional",
      },
    ];
    const markdown = renderReport({ comparison, changes });
    const breakingRows = markdown.split("\n").filter((line) => /^\| SD-B\d{3} /.test(line));
    expect(breakingRows).toHaveLength(2);
    expect(markdown).toContain("/a\\|b");
  });

  it("scopes empty-change wording to analysed contract rules", () => {
    const comparison = {
      _id: "66a1f0c2e4b0a1b2c3d4e5f6",
      apiName: "orders",
      verdict: "Identical",
      engineVersion: "1.4.0",
      createdAt: new Date("2026-12-11T10:00:00Z"),
      summary: { breaking: 0, risky: 0, unanalysed: 0, safe: 0 },
      notAnalysed: [],
    };
    const markdown = renderReport({ comparison, changes: [] });
    expect(markdown).toContain("No differences were found by the analysed contract rules.");
    expect(markdown).not.toContain("specifications are equivalent");
  });
});
