import { describe, expect, it } from "vitest";
import { loadEnv } from "../../src/config/env.js";
import { pointerEscape, show, structurallyEqual, truncate } from "../../src/engine/util.js";
import { redactSecrets } from "../../src/utils/redact.js";
import { escapeRegex } from "../../src/utils/regex.js";
import { pageInfo, pageWindow } from "../../src/utils/pagination.js";

const validEnv = {
  MONGODB_URI: "mongodb://127.0.0.1:27017/specdiff",
  CLIENT_ORIGIN: "http://localhost:5173",
};

describe("environment validation", () => {
  it("applies defaults and accepts a valid configuration", () => {
    const env = loadEnv(validEnv);
    expect(env).toMatchObject({ PORT: 5000, MAX_UPLOAD_BYTES: 1048576, RATE_LIMIT_MAX: 60 });
  });

  it("names the variable but never its value when a setting is invalid", () => {
    try {
      loadEnv({ ...validEnv, MONGODB_URI: "postgres://user:secret@host/db" });
      throw new Error("expected failure");
    } catch (error) {
      expect(error.message).toContain("MONGODB_URI");
      expect(error.message).not.toContain("secret");
    }
  });
});

describe("text and pointer helpers", () => {
  it("escapes JSON Pointer segments", () => {
    expect(pointerEscape("/pets/{id}~")).toBe("~1pets~1{id}~0");
  });

  it("truncates with an ellipsis at the limit", () => {
    expect(truncate("abcdef", 4)).toBe("abc…");
    expect(truncate("abc", 4)).toBe("abc");
  });

  it("renders cyclic values without throwing", () => {
    const cyclic = {};
    cyclic.self = cyclic;
    expect(show(cyclic)).toBe("[object]");
    expect(show(undefined)).toBe("(absent)");
  });

  it("compares cyclic structures by value", () => {
    const first = { name: "node" };
    first.self = first;
    const second = { name: "node" };
    second.self = second;
    expect(structurallyEqual(first, second)).toBe(true);
  });

  it("redacts credentials in connection strings", () => {
    expect(redactSecrets("failed mongodb://admin:pw@host:27017/db")).toBe(
      "failed mongodb://***@host:27017/db",
    );
  });

  it("escapes regular expression metacharacters", () => {
    expect(escapeRegex("a.b*(c)")).toBe("a\\.b\\*\\(c\\)");
  });
});

describe("pagination", () => {
  it("computes the skip and page metadata", () => {
    expect(pageWindow({ page: 3, limit: 25 })).toEqual({ skip: 50, limit: 25 });
    expect(pageInfo({ page: 1, limit: 25, total: 0 })).toEqual({
      page: 1,
      limit: 25,
      total: 0,
      totalPages: 1,
    });
  });
});
