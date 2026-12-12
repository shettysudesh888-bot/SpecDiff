import { describe, expect, it } from "vitest";
import { validateSpec } from "../../../src/engine/validateSpec.js";
import { parseSpecText } from "../../../src/engine/parseSpec.js";
import { loadFixture } from "../../helpers/fixtures.js";

describe("validateSpec", () => {
  it("accepts a valid 3.0 document", async () => {
    const { doc } = parseSpecText(loadFixture("orders-v1.yaml"));
    await expect(validateSpec(doc)).resolves.toEqual({ openapiVersion: "3.0.3" });
  });

  it("rejects a 3.1 document and names the version found (T-18, AC-04)", async () => {
    const { doc } = parseSpecText(loadFixture("invalid-version-3.1.json"));
    await expect(validateSpec(doc)).rejects.toMatchObject({
      status: 422,
      code: "SPEC_UNSUPPORTED_VERSION",
      message: expect.stringContaining("3.1.0"),
    });
  });

  it("reports a reference that does not resolve", async () => {
    const doc = {
      openapi: "3.0.3",
      info: { title: "t", version: "1" },
      paths: {},
      components: {},
      x: { $ref: "#/components/schemas/Missing" },
    };
    await expect(validateSpec(doc)).rejects.toMatchObject({ status: 422, code: "SPEC_INVALID" });
  });

  it("returns at most five structural messages", async () => {
    const doc = { openapi: "3.0.3", paths: { "/a": { get: { responses: {} } } } };
    try {
      await validateSpec(doc);
      throw new Error("expected validation to fail");
    } catch (error) {
      expect(error.code).toBe("SPEC_INVALID");
      expect(error.details.length).toBeGreaterThan(0);
      expect(error.details.length).toBeLessThanOrEqual(5);
    }
  });
});
