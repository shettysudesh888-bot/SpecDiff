import { describe, expect, it } from "vitest";
import { readFilters, toggleSeverity, writeFilters } from "../lib/changeFilters.js";

describe("change filter URL state", () => {
  it("reads repeated severities and ignores unknown values", () => {
    const params = new URLSearchParams(
      "severity=breaking&severity=bogus&severity=breaking&path=/orders",
    );
    expect(readFilters(params)).toEqual({
      severity: ["breaking"],
      path: "/orders",
      q: "",
      page: 1,
    });
  });

  it("clamps a bad page number to 1", () => {
    expect(readFilters(new URLSearchParams("page=-4")).page).toBe(1);
    expect(readFilters(new URLSearchParams("page=abc")).page).toBe(1);
  });

  it("writes only the filters that are set and omits page 1", () => {
    const text = writeFilters({
      severity: ["risky", "safe"],
      path: "",
      q: "enum",
      page: 1,
    }).toString();
    expect(text).toBe("severity=risky&severity=safe&q=enum");
  });

  it("keeps the page when it is past the first", () => {
    expect(writeFilters({ severity: [], path: "", q: "", page: 3 }).toString()).toBe("page=3");
  });

  it("toggles a severity on and off", () => {
    expect(toggleSeverity([], "breaking")).toEqual(["breaking"]);
    expect(toggleSeverity(["breaking", "safe"], "breaking")).toEqual(["safe"]);
  });
});
