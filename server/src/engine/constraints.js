import { structurallyEqual } from "./util.js";

const lower = ["minLength", "minItems", "minProperties"];
const upper = ["maxLength", "maxItems", "maxProperties"];
export const HANDLED_SCHEMA_KEYWORDS = new Set([
  "$ref",
  "type",
  "format",
  "enum",
  "nullable",
  "default",
  "description",
  "title",
  "example",
  "properties",
  "required",
  "items",
  "allOf",
  "oneOf",
  "anyOf",
  "not",
  "discriminator",
  ...lower,
  ...upper,
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "uniqueItems",
  "pattern",
  "multipleOf",
]);

/** Compares effective constraint values. The caller supplies the schema direction. */
export function compareConstraints(a, b, direction, report) {
  const emit = (keyword, before, after, stricter, evidenceValues = { old: before, new: after }) => {
    if (structurallyEqual(before, after)) return;
    const kind =
      stricter === null || !["request", "response"].includes(direction)
        ? "schema.constraintUnknown"
        : stricter
          ? "schema.constraintTightened"
          : "schema.constraintLoosened";
    report(kind, {
      keyword,
      oldValue: JSON.stringify(before) ?? "(absent)",
      newValue: JSON.stringify(after) ?? "(absent)",
      evidenceValues,
      message: `Constraint ${keyword} changed.`,
    });
  };
  for (const key of [...lower, ...upper]) {
    const x = a[key];
    const y = b[key];
    if (x === y) continue;
    const invalid = (value) => value !== undefined && (!Number.isInteger(value) || value < 0);
    if (invalid(x) || invalid(y)) {
      emit(key, x, y, null);
      continue;
    }
    const isLower = lower.includes(key);
    const before = x ?? (isLower ? 0 : Infinity);
    const after = y ?? (isLower ? 0 : Infinity);
    if (before !== after) emit(key, x, y, isLower ? after > before : after < before);
  }
  for (const [key, exclusive, isLower] of [
    ["minimum", "exclusiveMinimum", true],
    ["maximum", "exclusiveMaximum", false],
  ]) {
    const x = a[key];
    const y = b[key];
    const written = (node) => {
      const result = {};
      if (Object.hasOwn(node, key)) result[key] = node[key];
      if (Object.hasOwn(node, exclusive)) result[exclusive] = node[exclusive];
      return Object.keys(result).length ? result : undefined;
    };
    const invalid =
      (x !== undefined && !Number.isFinite(x)) ||
      (y !== undefined && !Number.isFinite(y)) ||
      (a[exclusive] !== undefined && typeof a[exclusive] !== "boolean") ||
      (b[exclusive] !== undefined && typeof b[exclusive] !== "boolean") ||
      (a[exclusive] === true && x === undefined) ||
      (b[exclusive] === true && y === undefined);
    const before = [x ?? null, x === undefined ? false : a[exclusive] === true];
    const after = [y ?? null, y === undefined ? false : b[exclusive] === true];
    if (invalid) {
      if (!structurallyEqual([x, a[exclusive]], [y, b[exclusive]]))
        emit(key, [x, a[exclusive]], [y, b[exclusive]], null, { old: written(a), new: written(b) });
      continue;
    }
    if (structurallyEqual(before, after)) continue;
    const oldBound = x ?? (isLower ? -Infinity : Infinity);
    const newBound = y ?? (isLower ? -Infinity : Infinity);
    const stricter =
      oldBound === newBound ? after[1] : isLower ? newBound > oldBound : newBound < oldBound;
    emit(key, before, after, stricter, { old: written(a), new: written(b) });
  }
  if (
    (a.uniqueItems !== undefined && typeof a.uniqueItems !== "boolean") ||
    (b.uniqueItems !== undefined && typeof b.uniqueItems !== "boolean")
  ) {
    if (!structurallyEqual(a.uniqueItems, b.uniqueItems))
      emit("uniqueItems", a.uniqueItems, b.uniqueItems, null);
  } else if ((a.uniqueItems === true) !== (b.uniqueItems === true))
    emit("uniqueItems", a.uniqueItems, b.uniqueItems, b.uniqueItems === true);
  for (const key of ["pattern", "multipleOf"])
    if (!structurallyEqual(a[key], b[key])) emit(key, a[key], b[key], null);
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!HANDLED_SCHEMA_KEYWORDS.has(key) && !structurallyEqual(a[key], b[key]))
      emit(key, a[key], b[key], null);
  }
}
