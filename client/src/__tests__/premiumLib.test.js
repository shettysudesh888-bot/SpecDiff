import { describe, expect, it } from "vitest";
import { prettyJson, tokenizeJson } from "../lib/jsonHighlight.js";
import { numberLines } from "../lib/lineDiff.js";
import { readMethod, withMethod } from "../lib/changeFilters.js";
import { formatDuration, isLegacyEngine } from "../lib/format.js";

describe("JSON highlighting", () => {
  it("never changes the text: tokens join back to the input", () => {
    const samples = [
      '{\n  "type": "string",\n  "enum": ["a", "b"],\n  "max": -1.5e3,\n  "ok": true,\n  "x": null\n}',
      '{"truncated": "abc',
      "plain text, not JSON",
      "",
    ];
    for (const text of samples) {
      expect(
        tokenizeJson(text)
          .map((token) => token.text)
          .join(""),
      ).toBe(text);
    }
  });

  it("distinguishes keys, strings, numbers and literals", () => {
    const types = tokenizeJson('{"a": "b", "n": 2, "t": false}')
      .filter((token) => token.type !== "plain" && token.type !== "punct")
      .map((token) => `${token.type}:${token.text}`);
    expect(types).toEqual([
      'key:"a"',
      'string:"b"',
      'key:"n"',
      "number:2",
      'key:"t"',
      "literal:false",
    ]);
  });

  it("pretty-prints valid JSON and leaves invalid text untouched", () => {
    expect(prettyJson('{"a":1}')).toMatchObject({ ok: true, text: '{\n  "a": 1\n}' });
    expect(prettyJson("{")).toMatchObject({ ok: false, text: "{" });
  });
});

describe("numbered line diff", () => {
  it("numbers old and new lines independently", () => {
    expect(
      numberLines([
        { kind: "same", text: "a" },
        { kind: "removed", text: "b" },
        { kind: "added", text: "c" },
      ]),
    ).toEqual([
      { kind: "same", text: "a", oldNumber: 1, newNumber: 1 },
      { kind: "removed", text: "b", oldNumber: 2, newNumber: null },
      { kind: "added", text: "c", oldNumber: null, newNumber: 2 },
    ]);
  });
});

describe("method filter URL state", () => {
  it("accepts known methods in any case and ignores others", () => {
    expect(readMethod(new URLSearchParams("method=get"))).toBe("GET");
    expect(readMethod(new URLSearchParams("method=TRACE"))).toBe("");
    expect(readMethod(new URLSearchParams(""))).toBe("");
  });

  it("adds and removes the method without touching other filters", () => {
    const base = new URLSearchParams("severity=breaking&page=2");
    expect(withMethod(base, "POST").toString()).toBe("severity=breaking&page=2&method=POST");
    expect(withMethod(new URLSearchParams("method=GET&q=x"), "").toString()).toBe("q=x");
  });
});

describe("formatting helpers", () => {
  it("formats durations and hides missing values", () => {
    expect(formatDuration(3)).toBe("3 ms");
    expect(formatDuration(2500)).toBe("2.50 s");
    expect(formatDuration(null)).toBeNull();
    expect(formatDuration(undefined)).toBeNull();
  });

  it("flags only engine 1.0.0 as the earlier engine", () => {
    expect(isLegacyEngine("1.0.0")).toBe(true);
    expect(isLegacyEngine("1.1.0")).toBe(false);
  });
});
