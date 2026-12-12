import { describe, expect, it } from "vitest";
import { assertTestDatabaseName } from "../helpers/database.js";

describe("disposable database guard", () => {
  it("rejects the configured application database even if its name has the test prefix", () => {
    expect(() =>
      assertTestDatabaseName("specdiff_test_application", "specdiff_test_application"),
    ).toThrow();
    expect(() => assertTestDatabaseName("specdiff", "specdiff")).toThrow();
    expect(() =>
      assertTestDatabaseName("specdiff_test_20261212_ab12cd34", "specdiff"),
    ).not.toThrow();
  });
});
