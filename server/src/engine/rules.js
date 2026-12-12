import { SUGGESTIONS } from "./suggestions.js";

/**
 * The rule table. Every rule ID used by classify.js must exist here. Severity and suggestion come
 * only from this table, so changing a rule is a single edit that the rules unit test checks.
 */
export const RULES = [
  {
    id: "SD-B012",
    severity: "breaking",
    title: "Request constraint tightened",
    suggestion: SUGGESTIONS.constraint,
  },
  {
    id: "SD-S010",
    severity: "safe",
    title: "Request constraint relaxed",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-S011",
    severity: "safe",
    title: "Response constraint tightened",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-R008",
    severity: "risky",
    title: "Response constraint relaxed",
    suggestion: SUGGESTIONS.constraint,
  },
  {
    id: "SD-U004",
    severity: "unanalysed",
    title: "Constraint requires review",
    suggestion: SUGGESTIONS.constraint,
  },
  {
    id: "SD-B001",
    severity: "breaking",
    title: "Operation or path removed",
    suggestion: SUGGESTIONS.keepForOneRelease,
  },
  {
    id: "SD-B002",
    severity: "breaking",
    title: "Response status code removed",
    suggestion: SUGGESTIONS.keepForOneRelease,
  },
  {
    id: "SD-B003",
    severity: "breaking",
    title: "Required parameter added",
    suggestion: SUGGESTIONS.parameterAdded,
  },
  {
    id: "SD-B004",
    severity: "breaking",
    title: "Optional parameter became required",
    suggestion: SUGGESTIONS.parameterRequired,
  },
  {
    id: "SD-B005",
    severity: "breaking",
    title: "Path parameter removed or moved",
    suggestion: SUGGESTIONS.pathParameter,
  },
  {
    id: "SD-B006",
    severity: "breaking",
    title: "Request body became required",
    suggestion: SUGGESTIONS.bodyRequired,
  },
  {
    id: "SD-B007",
    severity: "breaking",
    title: "Required request property added",
    suggestion: SUGGESTIONS.parameterAdded,
  },
  {
    id: "SD-B008",
    severity: "breaking",
    title: "Property type changed",
    suggestion: SUGGESTIONS.typeChanged,
  },
  {
    id: "SD-B009",
    severity: "breaking",
    title: "Enum value removed or accepted values narrowed",
    suggestion: SUGGESTIONS.enumRemoved,
  },
  {
    id: "SD-B010",
    severity: "breaking",
    title: "Response property removed",
    suggestion: SUGGESTIONS.keepForOneRelease,
  },
  {
    id: "SD-B011",
    severity: "breaking",
    title: "Media type removed",
    suggestion: SUGGESTIONS.keepForOneRelease,
  },
  {
    id: "SD-R001",
    severity: "risky",
    title: "Parameter removed",
    suggestion: SUGGESTIONS.parameterRemoved,
  },
  {
    id: "SD-R002",
    severity: "risky",
    title: "Enum value added to a response",
    suggestion: SUGGESTIONS.enumResponse,
  },
  {
    id: "SD-R003",
    severity: "risky",
    title: "Response property became optional",
    suggestion: SUGGESTIONS.responseOptional,
  },
  {
    id: "SD-R004",
    severity: "risky",
    title: "String format changed",
    suggestion: SUGGESTIONS.formatChanged,
  },
  {
    id: "SD-R005",
    severity: "risky",
    title: "Response property became nullable",
    suggestion: SUGGESTIONS.nullable,
  },
  {
    id: "SD-R006",
    severity: "risky",
    title: "Default value changed",
    suggestion: SUGGESTIONS.defaultChanged,
  },
  {
    id: "SD-R007",
    severity: "risky",
    title: "Request property or body removed",
    suggestion: SUGGESTIONS.requestRemoved,
  },
  {
    id: "SD-S001",
    severity: "safe",
    title: "Path, operation or media type added",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-S002",
    severity: "safe",
    title: "Optional parameter added or made optional",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-S003",
    severity: "safe",
    title: "Response property added",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-S004",
    severity: "safe",
    title: "Optional request property or body added",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-S005",
    severity: "safe",
    title: "Request constraint relaxed",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-S006",
    severity: "safe",
    title: "Response status code added",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-S007",
    severity: "safe",
    title: "Documentation only changed",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-S008",
    severity: "safe",
    title: "Enum value added to a request",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-S009",
    severity: "safe",
    title: "Response property became required or stricter",
    suggestion: SUGGESTIONS.none,
  },
  {
    id: "SD-U001",
    severity: "unanalysed",
    title: "Composition keyword present",
    suggestion: SUGGESTIONS.composition,
  },
  {
    id: "SD-U002",
    severity: "unanalysed",
    title: "Cycle or depth limit reached",
    suggestion: SUGGESTIONS.cycle,
  },
  {
    id: "SD-U003",
    severity: "unanalysed",
    title: "Array items added or removed",
    suggestion: SUGGESTIONS.itemsPresence,
  },
  {
    id: "SD-U005",
    severity: "unanalysed",
    title: "Unsupported construct changed",
    suggestion: SUGGESTIONS.unsupportedChanged,
  },
  {
    id: "SD-U000",
    severity: "unanalysed",
    title: "Internal: no rule matched this difference",
    suggestion: SUGGESTIONS.internal,
  },
];

export const RULE_BY_ID = Object.freeze(Object.fromEntries(RULES.map((rule) => [rule.id, rule])));
