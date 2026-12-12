import { RULE_BY_ID } from "./rules.js";
import { SEVERITY_RANK } from "./constants.js";

/**
 * Maps one raw difference to a rule ID. Direction matters: the same property change can break a
 * request but be safe for a response, so `direction` is part of the decision.
 * Returns SD-U000 when no branch applies, so an unknown case is never reported as safe.
 */
export function ruleIdFor(raw) {
  const isRequest = raw.direction === "request";
  switch (raw.kind) {
    case "path.removed":
    case "operation.removed":
      return "SD-B001";
    case "path.added":
    case "operation.added":
      return "SD-S001";
    case "parameter.removed":
      return raw.in === "path" ? "SD-B005" : "SD-R001";
    case "parameter.added":
      return raw.required ? "SD-B003" : "SD-S002";
    case "parameter.becameRequired":
      return "SD-B004";
    case "parameter.becameOptional":
      return "SD-S002";
    case "requestBody.added":
      return raw.required ? "SD-B006" : "SD-S004";
    case "requestBody.removed":
      return "SD-R007";
    case "requestBody.becameRequired":
      return "SD-B006";
    case "requestBody.becameOptional":
      return "SD-S005";
    case "mediaType.removed":
      return "SD-B011";
    case "mediaType.added":
      return "SD-S001";
    case "response.removed":
      return "SD-B002";
    case "response.added":
      return "SD-S006";
    case "operation.documented":
    case "schema.documentation":
      return "SD-S007";
    case "schema.typeChanged":
      return "SD-B008";
    case "schema.formatChanged":
      return "SD-R004";
    case "schema.enumValueRemoved":
      return "SD-B009";
    case "schema.enumValueAdded":
      return isRequest ? "SD-S008" : "SD-R002";
    case "schema.enumConstraintAdded":
      return isRequest ? "SD-B009" : "SD-R002";
    case "schema.enumConstraintRemoved":
      return isRequest ? "SD-S008" : "SD-R002";
    case "schema.nullableAdded":
      return isRequest ? "SD-S005" : "SD-R005";
    case "schema.nullableRemoved":
      return isRequest ? "SD-B008" : "SD-S009";
    case "schema.defaultChanged":
      return "SD-R006";
    case "schema.propertyRemoved":
      return isRequest ? "SD-R007" : "SD-B010";
    case "schema.propertyAdded":
      return isRequest ? "SD-S004" : "SD-S003";
    case "schema.propertyAddedRequired":
      return isRequest ? "SD-B007" : "SD-S003";
    case "schema.propertyBecameRequired":
      return isRequest ? "SD-B007" : "SD-S009";
    case "schema.propertyBecameOptional":
      return isRequest ? "SD-S005" : "SD-R003";
    case "schema.composition":
      return "SD-U001";
    case "schema.constraintUnknown":
      return "SD-U004";
    case "schema.constraintTightened":
      return isRequest ? "SD-B012" : "SD-S011";
    case "schema.constraintLoosened":
      return isRequest ? "SD-S010" : "SD-R008";
    case "schema.itemsPresence":
      return "SD-U003";
    case "unsupported.changed":
      return "SD-U005";
    case "schema.cycle":
    case "schema.depth":
    case "schema.budget":
      return "SD-U002";
    default:
      return "SD-U000";
  }
}

/** Attaches the rule ID, severity and suggestion to a raw difference. */
export function classify(raw) {
  const ruleId = ruleIdFor(raw);
  const rule = RULE_BY_ID[ruleId];
  return {
    kind: raw.kind,
    category: raw.category,
    method: raw.method ?? null,
    direction: raw.direction ?? null,
    path: raw.path,
    location: raw.location,
    oldValue: raw.oldValue,
    newValue: raw.newValue,
    evidenceValues: raw.evidenceValues,
    keyword: raw.keyword,
    message: raw.message,
    ruleId: rule.id,
    severity: rule.severity,
    suggestion: rule.suggestion,
    unmatched: ruleId === "SD-U000",
  };
}

/** Breaking first, then by path and location, so the same input always sorts the same way. */
export function compareChanges(a, b) {
  return (
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    String(a.path).localeCompare(String(b.path)) ||
    String(a.location).localeCompare(String(b.location)) ||
    a.ruleId.localeCompare(b.ruleId)
  );
}

export function classifyAll(rawChanges) {
  return rawChanges.map(classify).sort(compareChanges);
}
