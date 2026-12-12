import { describe, expect, it } from "vitest";
import { parseSpecText } from "../../../src/engine/parseSpec.js";
import { AppError } from "../../../src/utils/errors.js";
import { loadFixture } from "../../helpers/fixtures.js";

describe("parseSpecText", () => {
  it("parses YAML and JSON and reports the format", () => {
    expect(parseSpecText(loadFixture("orders-v1.yaml")).format).toBe("yaml");
    const json = JSON.stringify({ openapi: "3.0.3", info: {}, paths: {} });
    expect(parseSpecText(json)).toMatchObject({ format: "json", doc: { openapi: "3.0.3" } });
  });

  it("rejects a truncated JSON document with a position and no partial result (T-14)", () => {
    const truncated = '{"openapi": "3.0.3", "paths": {';
    expect(() => parseSpecText(truncated)).toThrow(AppError);
    try {
      parseSpecText(truncated);
    } catch (error) {
      expect(error.status).toBe(400);
      expect(error.message).toMatch(/line \d+, column \d+/);
    }
  });

  it("rejects malformed YAML indentation with a line and column (T-14)", () => {
    try {
      parseSpecText(loadFixture("malformed.yaml"));
      throw new Error("expected a parse error");
    } catch (error) {
      expect(error.status).toBe(400);
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.message).toMatch(/line \d+, column \d+/);
    }
  });

  it("rejects YAML alias expansion above the alias limit before expansion (T-16)", () => {
    expect(() => parseSpecText(loadFixture("unsafe-alias.yaml"))).toThrow(AppError);
  });

  it("rejects a document that is not an object", () => {
    expect(() => parseSpecText("- one\n- two\n")).toThrow(/OpenAPI object/);
  });
});
