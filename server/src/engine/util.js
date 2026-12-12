import { MAX_TEXT_LENGTH } from "./constants.js";

/** Escapes a key for use as one segment of a JSON Pointer (RFC 6901). */
export function pointerEscape(segment) {
  return String(segment).replace(/~/g, "~0").replace(/\//g, "~1");
}

/** Shortens text to the storage limit, marking the cut with an ellipsis. */
export function truncate(text, max = MAX_TEXT_LENGTH) {
  const value = String(text);
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

/** Renders a value for a change record. Cyclic or unserialisable values fall back to a placeholder. */
export function show(value) {
  if (value === undefined) {
    return "(absent)";
  }
  try {
    return truncate(JSON.stringify(value) ?? String(value));
  } catch {
    return "[object]";
  }
}

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Structural equality that tolerates cycles. A pair already being compared is assumed equal,
 * which is the standard coinductive reading and keeps recursive schemas finite.
 */
export function structurallyEqual(a, b, seen = new Map()) {
  if (a === b) {
    return true;
  }
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  const previous = seen.get(a);
  if (previous?.has(b)) {
    return true;
  }
  if (previous) {
    previous.add(b);
  } else {
    seen.set(a, new Set([b]));
  }
  if (Array.isArray(a)) {
    return (
      a.length === b.length && a.every((item, index) => structurallyEqual(item, b[index], seen))
    );
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every((key) => Object.hasOwn(b, key) && structurallyEqual(a[key], b[key], seen));
}
