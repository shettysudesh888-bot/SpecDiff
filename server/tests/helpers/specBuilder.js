/** Small builders for inline OpenAPI documents, so each rule test shows its input directly. */
export function makeDoc(paths = {}, components = {}) {
  return { openapi: "3.0.3", info: { title: "Test API", version: "1.0.0" }, paths, components };
}

export function jsonBody(schema, required = false) {
  return { required, content: { "application/json": { schema } } };
}

export function jsonResponse(schema, description = "OK") {
  return { description, content: { "application/json": { schema } } };
}
