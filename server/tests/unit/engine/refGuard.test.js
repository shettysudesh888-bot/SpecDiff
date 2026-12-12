import { describe, expect, it } from "vitest";
import { assertLocalRefs, findRefValues } from "../../../src/engine/refGuard.js";
import { AppError } from "../../../src/utils/errors.js";

describe("refGuard (T-15)", () => {
  it.each([
    [
      "an https URL",
      '{"$ref": "https://example.test/schema.yaml"}',
      "https://example.test/schema.yaml",
    ],
    ["a file URL", "$ref: 'file:///etc/passwd'", "file:///etc/passwd"],
    ["a relative path", '"$ref": "../other.yaml"', "../other.yaml"],
    ["a bare file name", "$ref: other.yaml", "other.yaml"],
  ])("rejects %s and names it", (_label, text, expected) => {
    const refs = findRefValues(text);
    expect(refs).toContain(expected);
    expect(() => assertLocalRefs(refs)).toThrow(AppError);
    try {
      assertLocalRefs(refs);
    } catch (error) {
      expect(error.status).toBe(422);
      expect(error.code).toBe("EXTERNAL_REF");
      expect(error.message).toContain(expected);
    }
  });

  it("accepts local pointers", () => {
    const refs = findRefValues('{"$ref": "#/components/schemas/Pet"}');
    expect(refs).toEqual(["#/components/schemas/Pet"]);
    expect(() => assertLocalRefs(refs)).not.toThrow();
  });
});
