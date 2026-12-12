import { METHODS } from "./constants.js";
import { isPlainObject } from "./util.js";
import { HANDLED_SCHEMA_KEYWORDS } from "./constraints.js";

/**
 * Lists constructs the engine does not compare, so the report can say what was left out.
 * Only presence is checked. Their contents are never read.
 */
export function findNotAnalysed(doc) {
  const found = new Set();
  if (isPlainObject(doc.webhooks) && Object.keys(doc.webhooks).length > 0) {
    found.add("webhooks");
  }
  const components = isPlainObject(doc.components) ? doc.components : {};
  for (const key of ["callbacks", "links", "securitySchemes"]) {
    if (isPlainObject(components[key]) && Object.keys(components[key]).length > 0) {
      found.add(`components.${key}`);
    }
  }
  const paths = isPlainObject(doc.paths) ? doc.paths : {};
  for (const item of Object.values(paths)) {
    if (!isPlainObject(item)) {
      continue;
    }
    for (const method of METHODS) {
      const op = item[method];
      if (!isPlainObject(op)) {
        continue;
      }
      if (op.callbacks !== undefined) {
        found.add("operation callbacks");
      }
      if (
        op.responses &&
        Object.values(op.responses).some((r) => isPlainObject(r) && r.links !== undefined)
      ) {
        found.add("operation links");
      }
    }
  }
  for (const label of findUnanalysedSchemaParts(doc)) {
    found.add(label);
  }
  return [...found].sort();
}

/** Schema validation keywords that require manual review when changed (no directional rule). */
const MANUAL_REVIEW_KEYWORDS = ["pattern", "multipleOf"];

/**
 * Lists schema parts the engine does not compare: discriminator, and validation keywords such as
 * maxLength or pattern. The report names them so that nothing is silently treated as compared.
 */
export function findUnanalysedSchemaParts(doc) {
  const labels = new Set();
  const keywordsFound = new Set();
  const unknown = new Set();
  const schemaSeen = new Set();
  const documentSeen = new Set();
  const visitSchema = (node) => {
    if (!isPlainObject(node) || schemaSeen.has(node)) return;
    schemaSeen.add(node);
    if (node.discriminator !== undefined) labels.add("discriminator (schema polymorphism)");
    for (const key of ["allOf", "oneOf", "anyOf", "not"])
      if (node[key] !== undefined) labels.add(`${key} (schema composition)`);
    for (const keyword of MANUAL_REVIEW_KEYWORDS)
      if (node[keyword] !== undefined) keywordsFound.add(keyword);
    for (const keyword of Object.keys(node))
      if (!HANDLED_SCHEMA_KEYWORDS.has(keyword)) unknown.add(keyword);
    if (isPlainObject(node.properties)) Object.values(node.properties).forEach(visitSchema);
    if (isPlainObject(node.items)) visitSchema(node.items);
    if (isPlainObject(node.additionalProperties)) visitSchema(node.additionalProperties);
    for (const key of ["allOf", "oneOf", "anyOf"])
      if (Array.isArray(node[key])) node[key].forEach(visitSchema);
    visitSchema(node.not);
  };
  const visitDocument = (node) => {
    if (node === null || typeof node !== "object" || documentSeen.has(node)) return;
    documentSeen.add(node);
    if (isPlainObject(node) && Object.hasOwn(node, "schema")) visitSchema(node.schema);
    Object.values(node).forEach(visitDocument);
  };
  if (isPlainObject(doc.components?.schemas))
    Object.values(doc.components.schemas).forEach(visitSchema);
  visitDocument(doc);
  if (keywordsFound.size > 0) {
    labels.add(
      `schema validation keywords requiring manual review: ${[...keywordsFound].sort().join(", ")}`,
    );
  }
  if (unknown.size > 0)
    labels.add(`schema keywords not analysed: ${[...unknown].sort().join(", ")}`);
  return [...labels];
}
