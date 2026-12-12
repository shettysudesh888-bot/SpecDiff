import { AppError } from "../utils/errors.js";
import { isPlainObject } from "./util.js";

/**
 * Matches "$ref": value in JSON and YAML, with or without quotes around the key or value.
 * Group 2 is a double-quoted value, group 3 single-quoted, group 4 plain.
 */
const REF_PATTERN = /(["']?)\$ref\1\s*:\s*(?:"([^"\n]*)"|'([^'\n]*)'|([^\s,#\]}]+))/g;

/** Returns every $ref value found in the raw text, before any parsing. */
export function findRefValues(text) {
  const values = [];
  for (const match of text.matchAll(REF_PATTERN)) {
    values.push(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return values;
}

/**
 * Context-aware OpenAPI 3.0 reference collector.
 *
 * Unlike a naive key-name filter, this walker distinguishes user-defined map keys
 * (such as `schema.properties.example` or `components.schemas.description`) from
 * actual prose/example data fields (`Schema.example`, `Schema.default`, `ExampleObject.value`,
 * `Operation.description`, etc.).
 */
export function findRefValuesInDocument(doc) {
  const values = [];
  const seen = new Set();

  const recordRef = (node) => {
    if (isPlainObject(node) && typeof node.$ref === "string") {
      values.push(node.$ref);
    }
  };

  const visitMap = (node, visitEntry) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    for (const value of Object.values(node)) {
      visitEntry(value);
    }
  };

  const visitSchema = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    if (isPlainObject(node.properties)) {
      // Every key under schema.properties is a property name, even "example" or "description".
      visitMap(node.properties, visitSchema);
    }
    if (isPlainObject(node.items)) visitSchema(node.items);
    if (isPlainObject(node.additionalProperties)) visitSchema(node.additionalProperties);
    for (const key of ["allOf", "oneOf", "anyOf"]) {
      if (Array.isArray(node[key])) node[key].forEach(visitSchema);
    }
    if (isPlainObject(node.not)) visitSchema(node.not);
    // Schema.example, Schema.default, Schema.enum, Schema.description, Schema.title hold data/prose.
  };

  const visitExampleObject = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    // ExampleObject.value, summary, description hold literal payload/prose data.
  };

  const visitMediaType = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    if (isPlainObject(node.schema)) visitSchema(node.schema);
    if (isPlainObject(node.examples)) visitMap(node.examples, visitExampleObject);
    if (isPlainObject(node.encoding)) {
      visitMap(node.encoding, (enc) => {
        if (isPlainObject(enc?.headers)) visitMap(enc.headers, visitHeader);
      });
    }
    // MediaType.example holds literal payload data.
  };

  const visitHeader = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    if (isPlainObject(node.schema)) visitSchema(node.schema);
    if (isPlainObject(node.examples)) visitMap(node.examples, visitExampleObject);
    if (isPlainObject(node.content)) visitMap(node.content, visitMediaType);
  };

  const visitParameter = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    if (isPlainObject(node.schema)) visitSchema(node.schema);
    if (isPlainObject(node.examples)) visitMap(node.examples, visitExampleObject);
    if (isPlainObject(node.content)) visitMap(node.content, visitMediaType);
  };

  const visitRequestBody = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    if (isPlainObject(node.content)) visitMap(node.content, visitMediaType);
  };

  const visitLink = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
  };

  const visitResponse = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    if (isPlainObject(node.headers)) visitMap(node.headers, visitHeader);
    if (isPlainObject(node.content)) visitMap(node.content, visitMediaType);
    if (isPlainObject(node.links)) visitMap(node.links, visitLink);
  };

  const visitCallback = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    for (const [key, value] of Object.entries(node)) {
      if (key === "$ref" || key.startsWith("x-")) continue;
      visitPathItem(value);
    }
  };

  const visitOperation = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    if (Array.isArray(node.parameters)) node.parameters.forEach(visitParameter);
    if (isPlainObject(node.requestBody)) visitRequestBody(node.requestBody);
    if (isPlainObject(node.responses)) visitMap(node.responses, visitResponse);
    if (isPlainObject(node.callbacks)) visitMap(node.callbacks, visitCallback);
  };

  const visitPathItem = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
    if (Array.isArray(node.parameters)) node.parameters.forEach(visitParameter);
    for (const method of ["get", "put", "post", "delete", "options", "head", "patch", "trace"]) {
      if (isPlainObject(node[method])) visitOperation(node[method]);
    }
  };

  const visitSecurityScheme = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    recordRef(node);
  };

  const visitComponents = (node) => {
    if (!isPlainObject(node) || seen.has(node)) return;
    seen.add(node);
    if (isPlainObject(node.schemas)) visitMap(node.schemas, visitSchema);
    if (isPlainObject(node.responses)) visitMap(node.responses, visitResponse);
    if (isPlainObject(node.parameters)) visitMap(node.parameters, visitParameter);
    if (isPlainObject(node.examples)) visitMap(node.examples, visitExampleObject);
    if (isPlainObject(node.requestBodies)) visitMap(node.requestBodies, visitRequestBody);
    if (isPlainObject(node.headers)) visitMap(node.headers, visitHeader);
    if (isPlainObject(node.securitySchemes)) visitMap(node.securitySchemes, visitSecurityScheme);
    if (isPlainObject(node.links)) visitMap(node.links, visitLink);
    if (isPlainObject(node.callbacks)) visitMap(node.callbacks, visitCallback);
    for (const [key, value] of Object.entries(node)) {
      if (key.startsWith("x-")) visitGeneric(value);
    }
  };

  const visitGeneric = (node) => {
    if (node === null || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      node.forEach(visitGeneric);
      return;
    }
    recordRef(node);
    for (const [key, value] of Object.entries(node)) {
      if (key === "$ref") continue;
      visitGeneric(value);
    }
  };

  if (isPlainObject(doc)) {
    seen.add(doc);
    if (isPlainObject(doc.paths)) visitMap(doc.paths, visitPathItem);
    if (isPlainObject(doc.webhooks)) visitMap(doc.webhooks, visitPathItem);
    if (isPlainObject(doc.components)) visitComponents(doc.components);
  } else if (Array.isArray(doc)) {
    visitGeneric(doc);
  }

  return values;
}

/** Rejects any reference that is not a local JSON Pointer. Names the first offending reference. */
export function assertLocalRefs(values) {
  for (const value of values) {
    if (!value.startsWith("#/")) {
      throw new AppError(
        422,
        "EXTERNAL_REF",
        `External reference "${value}" is not allowed. Inline the referenced schema, or use a local reference that starts with #/.`,
        [value],
      );
    }
  }
}

/**
 * Validates all OpenAPI Reference Objects in the parsed document.
 * Raw-text regex scanning is intentionally avoided because "$ref" strings can legitimately appear
 * inside YAML comments, descriptions, summaries, and example payloads.
 */
export function assertNoExternalRefs(_text, doc) {
  if (isPlainObject(doc) || Array.isArray(doc)) {
    assertLocalRefs(findRefValuesInDocument(doc));
  }
}
