import { describe, expect, it } from "vitest";
import {
  canCompare,
  validateApiName,
  validateFile,
  validateVersionLabel,
} from "../lib/validation.js";

function fakeFile(name, size = 10) {
  return { name, size };
}

describe("validateFile", () => {
  it("asks for a file when none is chosen", () => {
    expect(validateFile(null)).toBe("Choose a file.");
  });

  it("accepts JSON and YAML extensions in any case", () => {
    expect(validateFile(fakeFile("orders.json"))).toBeNull();
    expect(validateFile(fakeFile("ORDERS.YAML"))).toBeNull();
    expect(validateFile(fakeFile("orders.yml"))).toBeNull();
  });

  it("rejects other extensions", () => {
    expect(validateFile(fakeFile("orders.txt"))).toBe("Choose a .json, .yaml or .yml file.");
  });

  it("rejects empty files", () => {
    expect(validateFile(fakeFile("orders.json", 0))).toBe("The file is empty.");
  });

  it("rejects files over 1 MB and allows exactly 1 MB", () => {
    expect(validateFile(fakeFile("big.json", 1048577))).toMatch(/larger than 1,048,576 bytes/);
    expect(validateFile(fakeFile("edge.json", 1048576))).toBeNull();
  });
});

describe("validateApiName", () => {
  it("accepts names the server accepts", () => {
    expect(validateApiName("orders-api.v1_test")).toBeNull();
  });

  it("rejects empty, spaced and over-long names", () => {
    expect(validateApiName("")).toBe("Enter an API name.");
    expect(validateApiName("my api")).toMatch(/letters, digits/);
    expect(validateApiName("a".repeat(101))).toBe("Use 100 characters or fewer.");
  });
});

describe("validateVersionLabel", () => {
  it("requires a non-blank label of 50 characters or fewer", () => {
    expect(validateVersionLabel("   ")).toBe("Enter a version label.");
    expect(validateVersionLabel("v1")).toBeNull();
    expect(validateVersionLabel("x".repeat(51))).toBe("Use 50 characters or fewer.");
  });
});

describe("canCompare", () => {
  const valid = (name) => ({
    file: fakeFile(`${name}.yaml`),
    apiName: "orders",
    versionLabel: "v1",
  });

  it("is enabled only when both slots are valid and name the same API", () => {
    expect(canCompare(valid("a"), valid("b"))).toBe(true);
  });

  it("is disabled when the API names differ", () => {
    const other = { ...valid("b"), apiName: "billing" };
    expect(canCompare(valid("a"), other)).toBe(false);
  });

  it("is disabled when a slot has no file", () => {
    expect(canCompare(valid("a"), { ...valid("b"), file: null })).toBe(false);
  });
});
