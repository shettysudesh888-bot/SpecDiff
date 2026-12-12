/** Boundary conditions from the test-case matrix (blueprint section 9). None of these need a database. */
import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../src/engine/index.js";
import { truncate } from "../../src/engine/util.js";
import { changeListQuery, comparisonListQuery } from "../../src/validation/schemas.js";
import { parseOrThrow } from "../../src/middleware/validate.js";
import { pageInfo, pageWindow } from "../../src/utils/pagination.js";
import { makeDoc } from "../helpers/specBuilder.js";

describe("boundary conditions", () => {
  it("a spec with no paths compares to zero changes without error", () => {
    const result = compareSpecs(makeDoc({}), makeDoc({}));
    expect(result.changes).toHaveLength(0);
    expect(result.verdict).toBe("Identical");
  });

  it("keeps a value of exactly 500 characters and truncates a longer one with an ellipsis", () => {
    const exact = "a".repeat(500);
    expect(truncate(exact)).toBe(exact);
    const longer = truncate("a".repeat(501));
    expect(longer).toHaveLength(500);
    expect(longer.endsWith("…")).toBe(true);
  });

  it("accepts limit 1 and 100 for the changes list and rejects 0 and 101", () => {
    expect(parseOrThrow(changeListQuery, { limit: "1" }).limit).toBe(1);
    expect(parseOrThrow(changeListQuery, { limit: "100" }).limit).toBe(100);
    expect(() => parseOrThrow(changeListQuery, { limit: "0" })).toThrow();
    expect(() => parseOrThrow(changeListQuery, { limit: "101" })).toThrow();
  });

  it("defaults page to 1 and limit to 25 for history", () => {
    expect(parseOrThrow(comparisonListQuery, {})).toMatchObject({ page: 1, limit: 25 });
  });

  it("a page beyond the last page is an empty window with the correct total", () => {
    const window = pageWindow({ page: 99, limit: 25 });
    expect(window.skip).toBe(98 * 25);
    expect(pageInfo({ page: 99, limit: 25, total: 42 })).toEqual({
      page: 99,
      limit: 25,
      total: 42,
      totalPages: 2,
    });
  });
});
