import { isPlainObject } from "./util.js";

/** Longest chain of $ref values followed before giving up. Stops reference chains that loop. */
const MAX_REF_CHAIN = 20;

/**
 * Looks up a local JSON Pointer such as "#/components/schemas/Pet" inside the document.
 * Returns undefined for anything that is not a local pointer or does not exist.
 */
export function pointerLookup(root, ref) {
  if (typeof ref !== "string" || !ref.startsWith("#/")) {
    return undefined;
  }
  const segments = ref
    .slice(2)
    .split("/")
    .map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"));
  let current = root;
  for (const segment of segments) {
    if (!isPlainObject(current) && !Array.isArray(current)) {
      return undefined;
    }
    if (!Object.hasOwn(current, segment)) {
      return undefined;
    }
    current = current[segment];
  }
  return current;
}

/**
 * Follows $ref values to the object they point to. Returns the original node when it has no
 * $ref. The target is shared, not copied, so circular references are represented by identity.
 */
export function resolveNode(root, node) {
  let current = node;
  let hops = 0;
  while (isPlainObject(current) && typeof current.$ref === "string") {
    hops += 1;
    if (hops > MAX_REF_CHAIN) {
      return undefined;
    }
    current = pointerLookup(root, current.$ref);
  }
  return current;
}
