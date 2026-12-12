import { describe, expect, it } from "vitest";
import { lineDiff } from "../lib/lineDiff.js";

describe("line diff", () => {
  it("handles unchanged, added and removed lines", () => {
    expect(lineDiff("a\nb", "a\nc")).toEqual([
      { kind: "same", text: "a" },
      { kind: "removed", text: "b" },
      { kind: "added", text: "c" },
    ]);
    expect(lineDiff("", "a")).toEqual([{ kind: "added", text: "a" }]);
    expect(lineDiff("a", "")).toEqual([{ kind: "removed", text: "a" }]);
    expect(lineDiff("", "")).toEqual([]);
  });
  it("refuses more than 400 lines on either side", () => {
    expect(lineDiff(Array(402).join("x\n"), "")).toBeNull();
  });
});
