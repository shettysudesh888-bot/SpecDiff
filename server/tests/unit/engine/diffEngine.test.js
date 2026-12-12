import { describe, expect, it } from "vitest";
import { compareSpecs } from "../../../src/engine/index.js";
import { parseSpecText } from "../../../src/engine/parseSpec.js";
import { classify, ruleIdFor } from "../../../src/engine/classify.js";
import { verdictFor } from "../../../src/engine/index.js";
import { jsonBody, jsonResponse, makeDoc } from "../../helpers/specBuilder.js";
import { loadFixture } from "../../helpers/fixtures.js";

const ids = (oldDoc, newDoc) => compareSpecs(oldDoc, newDoc).changes.map((change) => change.ruleId);
const get = (responseSchema, parameters = []) =>
  makeDoc({ "/pets": { get: { parameters, responses: { 200: jsonResponse(responseSchema) } } } });
const petSchema = (properties, required = []) => ({ type: "object", properties, required });

describe("identity and whole-document changes", () => {
  it("reports zero changes when a specification is compared with itself (T-01, AC-10)", () => {
    const { doc } = parseSpecText(loadFixture("orders-v1.yaml"));
    const result = compareSpecs(doc, structuredClone(doc));
    expect(result.changes).toHaveLength(0);
    expect(result.verdict).toBe("Identical");
  });

  it("ignores composition keywords when both sides are identical", () => {
    const schema = { oneOf: [{ type: "string" }, { type: "integer" }] };
    expect(ids(get(schema), get(structuredClone(schema)))).toEqual([]);
  });

  it("removes an operation as SD-B001 (T-02)", () => {
    const oldDoc = makeDoc({
      "/pets": {
        get: { responses: { 200: { description: "ok" } } },
        delete: { responses: { 204: { description: "gone" } } },
      },
    });
    const newDoc = makeDoc({ "/pets": { get: { responses: { 200: { description: "ok" } } } } });
    const [change] = compareSpecs(oldDoc, newDoc).changes;
    expect(change).toMatchObject({
      ruleId: "SD-B001",
      severity: "breaking",
      method: "delete",
      path: "/pets",
    });
  });

  it("removes a whole path as SD-B001 at path level", () => {
    const oldDoc = makeDoc({ "/pets": { get: { responses: { 200: { description: "ok" } } } } });
    const change = compareSpecs(oldDoc, makeDoc({})).changes[0];
    expect(change).toMatchObject({ ruleId: "SD-B001", category: "path", method: null });
  });

  it("adds a path or operation as SD-S001", () => {
    const newDoc = makeDoc({ "/pets": { get: { responses: { 200: { description: "ok" } } } } });
    expect(ids(makeDoc({}), newDoc)).toEqual(["SD-S001"]);
  });

  it("removes a status code as SD-B002 and adds one as SD-S006", () => {
    const oldDoc = makeDoc({
      "/a": { get: { responses: { 200: { description: "a" }, 404: { description: "b" } } } },
    });
    const newDoc = makeDoc({
      "/a": { get: { responses: { 200: { description: "a" }, 202: { description: "c" } } } },
    });
    expect(ids(oldDoc, newDoc).sort()).toEqual(["SD-B002", "SD-S006"]);
  });

  it("reports documentation-only changes as SD-S007", () => {
    const oldDoc = makeDoc({
      "/a": { get: { summary: "One", responses: { 200: { description: "a" } } } },
    });
    const newDoc = makeDoc({
      "/a": { get: { summary: "Two", responses: { 200: { description: "a" } } } },
    });
    expect(ids(oldDoc, newDoc)).toEqual(["SD-S007"]);
  });
});

describe("parameters", () => {
  const query = (name, required) => ({ name, in: "query", required, schema: { type: "string" } });

  it("adds a required parameter as SD-B003 (T-03)", () => {
    expect(
      ids(get({ type: "string" }), get({ type: "string" }, [query("tenantId", true)])),
    ).toEqual(["SD-B003"]);
  });

  it("adds an optional parameter as SD-S002 (T-04)", () => {
    expect(ids(get({ type: "string" }), get({ type: "string" }, [query("sort", false)]))).toEqual([
      "SD-S002",
    ]);
  });

  it("makes an optional parameter required as SD-B004 (T-05)", () => {
    expect(
      ids(
        get({ type: "string" }, [query("limit", false)]),
        get({ type: "string" }, [query("limit", true)]),
      ),
    ).toEqual(["SD-B004"]);
  });

  it("makes a required parameter optional as SD-S002", () => {
    expect(
      ids(
        get({ type: "string" }, [query("limit", true)]),
        get({ type: "string" }, [query("limit", false)]),
      ),
    ).toEqual(["SD-S002"]);
  });

  it("removes a path parameter as SD-B005", () => {
    const pathParam = { name: "id", in: "path", required: true, schema: { type: "string" } };
    const oldDoc = makeDoc({
      "/pets/{id}": { parameters: [pathParam], get: { responses: { 200: { description: "ok" } } } },
    });
    const newDoc = makeDoc({
      "/pets/{id}": { get: { responses: { 200: { description: "ok" } } } },
    });
    expect(ids(oldDoc, newDoc)).toEqual(["SD-B005"]);
  });

  it("removes an optional query parameter as SD-R001", () => {
    expect(ids(get({ type: "string" }, [query("sort", false)]), get({ type: "string" }))).toEqual([
      "SD-R001",
    ]);
  });

  it("uses the operation-level parameter when both levels define the same name", () => {
    const pathLevel = { name: "limit", in: "query", required: false, schema: { type: "integer" } };
    const opLevel = { name: "limit", in: "query", required: true, schema: { type: "integer" } };
    const oldDoc = makeDoc({
      "/pets": {
        parameters: [pathLevel],
        get: { parameters: [opLevel], responses: { 200: { description: "ok" } } },
      },
    });
    const newDoc = makeDoc({
      "/pets": {
        parameters: [pathLevel],
        get: { parameters: [opLevel], responses: { 200: { description: "ok" } } },
      },
    });
    expect(ids(oldDoc, newDoc)).toEqual([]);
  });
});

describe("request bodies and media types", () => {
  const withBody = (body) =>
    makeDoc({
      "/pets": { post: { requestBody: body, responses: { 201: { description: "ok" } } } },
    });

  it("adds an optional request body as SD-S004", () => {
    expect(
      ids(
        makeDoc({ "/pets": { post: { responses: { 201: { description: "ok" } } } } }),
        withBody(jsonBody({ type: "object" })),
      ),
    ).toEqual(["SD-S004"]);
  });

  it("adds a required request body as SD-B006", () => {
    expect(
      ids(
        makeDoc({ "/pets": { post: { responses: { 201: { description: "ok" } } } } }),
        withBody(jsonBody({ type: "object" }, true)),
      ),
    ).toEqual(["SD-B006"]);
  });

  it("makes an existing request body required as SD-B006", () => {
    expect(
      ids(
        withBody(jsonBody({ type: "object" }, false)),
        withBody(jsonBody({ type: "object" }, true)),
      ),
    ).toEqual(["SD-B006"]);
  });

  it("makes an existing request body optional as SD-S005", () => {
    expect(
      ids(
        withBody(jsonBody({ type: "object" }, true)),
        withBody(jsonBody({ type: "object" }, false)),
      ),
    ).toEqual(["SD-S005"]);
  });

  it("removes a request body as SD-R007", () => {
    expect(
      ids(
        withBody(jsonBody({ type: "object" })),
        makeDoc({ "/pets": { post: { responses: { 201: { description: "ok" } } } } }),
      ),
    ).toEqual(["SD-R007"]);
  });

  it("removes a media type as SD-B011 and adds one as SD-S001", () => {
    const oldDoc = makeDoc({
      "/a": {
        get: {
          responses: {
            200: {
              description: "ok",
              content: {
                "application/json": { schema: { type: "string" } },
                "application/xml": { schema: { type: "string" } },
              },
            },
          },
        },
      },
    });
    const newDoc = makeDoc({
      "/a": {
        get: {
          responses: {
            200: {
              description: "ok",
              content: { "application/json": { schema: { type: "string" } } },
            },
          },
        },
      },
    });
    expect(ids(oldDoc, newDoc)).toEqual(["SD-B011"]);
    expect(ids(newDoc, oldDoc)).toEqual(["SD-S001"]);
  });
});

describe("response schemas", () => {
  it("removes a response property as SD-B010 (T-06)", () => {
    const oldDoc = get(petSchema({ id: { type: "string" }, nickname: { type: "string" } }));
    const newDoc = get(petSchema({ id: { type: "string" } }));
    expect(ids(oldDoc, newDoc)).toEqual(["SD-B010"]);
  });

  it("adds a response property as SD-S003 (T-07)", () => {
    expect(
      ids(
        get(petSchema({ id: { type: "string" } })),
        get(petSchema({ id: { type: "string" }, createdAt: { type: "string" } })),
      ),
    ).toEqual(["SD-S003"]);
  });

  it("adds an enum value to a response as SD-R002 (T-09)", () => {
    const oldDoc = get({ type: "string", enum: ["open", "sold"] });
    const newDoc = get({ type: "string", enum: ["open", "sold", "archived"] });
    expect(ids(oldDoc, newDoc)).toEqual(["SD-R002"]);
  });

  it("makes a response property optional as SD-R003", () => {
    expect(
      ids(
        get(petSchema({ name: { type: "string" } }, ["name"])),
        get(petSchema({ name: { type: "string" } })),
      ),
    ).toEqual(["SD-R003"]);
  });

  it("makes a response property required as SD-S009", () => {
    expect(
      ids(
        get(petSchema({ name: { type: "string" } })),
        get(petSchema({ name: { type: "string" } }, ["name"])),
      ),
    ).toEqual(["SD-S009"]);
  });

  it("makes a response property nullable as SD-R005", () => {
    expect(
      ids(
        get(petSchema({ age: { type: "integer" } })),
        get(petSchema({ age: { type: "integer", nullable: true } })),
      ),
    ).toEqual(["SD-R005"]);
  });

  it("changes a property type as SD-B008 (T-10)", () => {
    expect(
      ids(
        get(petSchema({ price: { type: "number" } })),
        get(petSchema({ price: { type: "string" } })),
      ),
    ).toEqual(["SD-B008"]);
  });

  it("changes a string format as SD-R004", () => {
    expect(
      ids(
        get(petSchema({ d: { type: "string", format: "date" } })),
        get(petSchema({ d: { type: "string", format: "date-time" } })),
      ),
    ).toEqual(["SD-R004"]);
  });

  it("changes a default value as SD-R006", () => {
    expect(
      ids(
        get(petSchema({ limit: { type: "integer", default: 20 } })),
        get(petSchema({ limit: { type: "integer", default: 50 } })),
      ),
    ).toEqual(["SD-R006"]);
  });

  it("changes a schema description as SD-S007", () => {
    expect(
      ids(
        get(petSchema({ n: { type: "string", description: "old" } })),
        get(petSchema({ n: { type: "string", description: "new" } })),
      ),
    ).toEqual(["SD-S007"]);
  });
});

describe("request schemas", () => {
  const request = (schema) =>
    makeDoc({
      "/pets": {
        post: { requestBody: jsonBody(schema), responses: { 201: { description: "ok" } } },
      },
    });

  it("removes a request property as SD-R007", () => {
    expect(
      ids(
        request(petSchema({ a: { type: "string" }, b: { type: "string" } })),
        request(petSchema({ a: { type: "string" } })),
      ),
    ).toEqual(["SD-R007"]);
  });

  it("adds a required request property as SD-B007 (T-03 family)", () => {
    expect(
      ids(
        request(petSchema({ a: { type: "string" } })),
        request(petSchema({ a: { type: "string" }, category: { type: "string" } }, ["category"])),
      ),
    ).toEqual(["SD-B007"]);
  });

  it("adds an optional request property as SD-S004", () => {
    expect(
      ids(
        request(petSchema({ a: { type: "string" } })),
        request(petSchema({ a: { type: "string" }, notes: { type: "string" } })),
      ),
    ).toEqual(["SD-S004"]);
  });

  it("makes a request property optional as SD-S005", () => {
    expect(
      ids(
        request(petSchema({ a: { type: "string" } }, ["a"])),
        request(petSchema({ a: { type: "string" } })),
      ),
    ).toEqual(["SD-S005"]);
  });

  it("makes an optional request property required as SD-B007", () => {
    expect(
      ids(
        request(petSchema({ a: { type: "string" } })),
        request(petSchema({ a: { type: "string" } }, ["a"])),
      ),
    ).toEqual(["SD-B007"]);
  });

  it("makes a request property nullable as a relaxation (SD-S005)", () => {
    expect(
      ids(
        request(petSchema({ a: { type: "string" } })),
        request(petSchema({ a: { type: "string", nullable: true } })),
      ),
    ).toEqual(["SD-S005"]);
  });

  it("removes nullable from a request property as SD-B008", () => {
    expect(
      ids(
        request(petSchema({ a: { type: "string", nullable: true } })),
        request(petSchema({ a: { type: "string" } })),
      ),
    ).toEqual(["SD-B008"]);
  });

  it("removes an enum value from a request schema as SD-B009 (T-08)", () => {
    expect(
      ids(
        request({ type: "string", enum: ["open", "sold"] }),
        request({ type: "string", enum: ["open"] }),
      ),
    ).toEqual(["SD-B009"]);
  });

  it("adds an enum value to a request schema as SD-S008", () => {
    expect(
      ids(
        request({ type: "string", enum: ["open"] }),
        request({ type: "string", enum: ["open", "sold"] }),
      ),
    ).toEqual(["SD-S008"]);
  });

  it("adds an enum constraint to a request schema as SD-B009, because accepted values shrink", () => {
    expect(ids(request({ type: "string" }), request({ type: "string", enum: ["open"] }))).toEqual([
      "SD-B009",
    ]);
  });
});

describe("recursion, composition and limits", () => {
  it("compares a self-referencing schema and reports one SD-U002 at the cycle (T-11)", () => {
    const { doc: oldDoc } = parseSpecText(loadFixture("tree-recursive.yaml"));
    const { doc: newDoc } = parseSpecText(loadFixture("tree-recursive-changed.yaml"));
    const result = compareSpecs(oldDoc, newDoc);
    const cycles = result.changes.filter((change) => change.ruleId === "SD-U002");
    expect(cycles).toHaveLength(1);
    expect(result.changes.some((change) => change.ruleId === "SD-B008")).toBe(true);
  });

  it("marks a composition keyword on one side as SD-U001, never safe (T-12)", () => {
    const oldDoc = get({ type: "object", properties: { pet: { type: "object" } } });
    const newDoc = get({
      type: "object",
      properties: { pet: { oneOf: [{ type: "object" }, { type: "string" }] } },
    });
    const changes = compareSpecs(oldDoc, newDoc).changes;
    expect(changes.map((change) => change.ruleId)).toEqual(["SD-U001"]);
    expect(changes[0].severity).toBe("unanalysed");
  });

  it("stops at the depth limit with SD-U002 instead of recursing further", () => {
    let oldSchema = { type: "string" };
    let newSchema = { type: "integer" };
    for (let depth = 0; depth < 60; depth += 1) {
      oldSchema = { type: "object", properties: { next: oldSchema } };
      newSchema = { type: "object", properties: { next: newSchema } };
    }
    const changes = compareSpecs(get(oldSchema), get(newSchema)).changes;
    expect(changes.some((change) => change.ruleId === "SD-U002")).toBe(true);
  });

  it("maps an unknown difference to SD-U000 rather than treating it as safe", () => {
    const raw = {
      kind: "something.new",
      category: "schema",
      method: null,
      path: "/x",
      location: "#/x",
      oldValue: "a",
      newValue: "b",
      message: "unknown",
    };
    expect(ruleIdFor(raw)).toBe("SD-U000");
    expect(classify(raw)).toMatchObject({
      ruleId: "SD-U000",
      severity: "unanalysed",
      unmatched: true,
    });
  });
});

describe("fixture pair: sorted, counted and verdicts", () => {
  const load = (name) => parseSpecText(loadFixture(name)).doc;

  it("classifies the breaking fixture as Breaking with breaking changes first", () => {
    const result = compareSpecs(load("orders-v1.yaml"), load("orders-v2-breaking.yaml"));
    expect(result.verdict).toBe("Breaking");
    expect(result.changes[0].severity).toBe("breaking");
    const severities = result.changes.map((change) => change.severity);
    expect(severities).toEqual(
      [...severities].sort(
        (a, b) =>
          ["breaking", "risky", "unanalysed", "safe"].indexOf(a) -
          ["breaking", "risky", "unanalysed", "safe"].indexOf(b),
      ),
    );
  });

  it("classifies the safe fixture as Compatible and the risky fixture as Compatible with risks", () => {
    expect(compareSpecs(load("orders-v1.yaml"), load("orders-v2-safe.yaml")).verdict).toBe(
      "Compatible",
    );
    expect(compareSpecs(load("orders-v1.yaml"), load("orders-v2-risky.yaml")).verdict).toBe(
      "Compatible with risks",
    );
  });

  it("counts summary values equal to the stored changes per severity (AC-07)", () => {
    const result = compareSpecs(load("orders-v1.yaml"), load("orders-v2-breaking.yaml"));
    for (const severity of ["breaking", "risky", "unanalysed", "safe"]) {
      expect(result.summary[severity]).toBe(
        result.changes.filter((change) => change.severity === severity).length,
      );
    }
  });

  it("gives every change a rule ID, severity, path and suggestion (AC-06)", () => {
    const result = compareSpecs(load("orders-v1.yaml"), load("orders-v2-breaking.yaml"));
    for (const change of result.changes) {
      expect(change.ruleId).toMatch(/^SD-[BRSU]\d{3}$/);
      expect(change.severity).toBeTruthy();
      expect(change.path).toBeTruthy();
      expect(change.suggestion).toBeTruthy();
    }
  });
});

describe("verdict rules", () => {
  it.each([
    [{ breaking: 0, risky: 0, unanalysed: 0, safe: 0 }, "Identical"],
    [{ breaking: 1, risky: 0, unanalysed: 1, safe: 0 }, "Breaking"],
    [{ breaking: 0, risky: 2, unanalysed: 1, safe: 0 }, "Needs review"],
    [{ breaking: 0, risky: 2, unanalysed: 0, safe: 3 }, "Compatible with risks"],
    [{ breaking: 0, risky: 0, unanalysed: 0, safe: 3 }, "Compatible"],
  ])("maps %j to %s", (summary, verdict) => {
    expect(verdictFor(summary)).toBe(verdict);
  });
});
