import { MAX_SCHEMA_COMPARISONS, MAX_SCHEMA_DEPTH } from "./constants.js";
import { resolveNode } from "./resolve.js";
import { isPlainObject, pointerEscape, show, structurallyEqual } from "./util.js";
import { compareConstraints } from "./constraints.js";

const COMPOSITION_KEYWORDS = ["allOf", "oneOf", "anyOf", "not"];

/**
 * Creates the shared context for one comparison run. `changes` collects raw differences and
 * `budget` caps the total number of schema pairs visited.
 */
export function createSchemaContext(oldRoot, newRoot, changes) {
  return { oldRoot, newRoot, changes, budget: { remaining: MAX_SCHEMA_COMPARISONS } };
}

/**
 * Compares two schemas recursively. `direction` is "request" or "response", because the same
 * change can be breaking for one and safe for the other. `meta` carries the operation context.
 */
export function diffSchemas(ctx, oldSchema, newSchema, direction, location, meta) {
  walk(ctx, oldSchema, newSchema, direction, location, meta, 0, []);
}

/**
 * Equality that follows $ref on both sides. Comparing raw nodes would treat two identical
 * "$ref" strings as equal even when the schemas they point to have changed.
 */
function equivalent(ctx, rawA, rawB) {
  const pending = [[rawA, rawB]];
  const seen = new Map();
  let inspected = 0;
  while (pending.length) {
    if (++inspected > MAX_SCHEMA_COMPARISONS) return false;
    const [left, right] = pending.pop();
    const a = resolveNode(ctx.oldRoot, left);
    const b = resolveNode(ctx.newRoot, right);
    if (a === b) continue;
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a) && a.length !== b.length) return false;
    const pairs = seen.get(a);
    if (pairs?.has(b)) continue;
    if (pairs) pairs.add(b);
    else seen.set(a, new Set([b]));
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (const key of keys) {
      if (!Object.hasOwn(b, key)) return false;
      pending.push([a[key], b[key]]);
    }
  }
  return true;
}

function walk(ctx, oldRaw, newRaw, direction, location, meta, depth, stack) {
  const a = resolveNode(ctx.oldRoot, oldRaw);
  const b = resolveNode(ctx.newRoot, newRaw);
  if ((a === undefined) !== (b === undefined)) {
    record(ctx, {
      kind: "unsupported.changed",
      direction,
      location,
      meta: { ...meta, category: "unsupported" },
      evidenceValues: { old: oldRaw, new: newRaw },
      oldValue: a === undefined ? "(absent)" : show(a.type ?? "schema"),
      newValue: b === undefined ? "(absent)" : show(b.type ?? "schema"),
      message: `Schema was ${a === undefined ? "added" : "removed"} and requires manual review.`,
    });
    return;
  }
  if (!isPlainObject(a) || !isPlainObject(b)) {
    return;
  }
  const report = (kind, detail) =>
    record(ctx, {
      kind,
      direction,
      location,
      meta,
      evidenceValues: { old: oldRaw, new: newRaw },
      ...detail,
    });

  if (ctx.budget.remaining <= 0) {
    report("schema.budget", {
      oldValue: "(limit)",
      newValue: "(limit)",
      message:
        "The comparison budget for this operation was reached, so part of the schema was not compared.",
    });
    return;
  }
  if (equivalent(ctx, oldRaw, newRaw)) {
    return;
  }
  ctx.budget.remaining -= 1;

  // A pair seen again on the current branch means a cycle. Report it and stop, rather than guess.
  if (stack.some(([x, y]) => x === a && y === b)) {
    report("schema.cycle", {
      oldValue: show(a.type ?? "object"),
      newValue: show(b.type ?? "object"),
      message: "A recursive schema was reached again, so its inner changes were not compared.",
    });
    return;
  }
  if (depth >= MAX_SCHEMA_DEPTH) {
    report("schema.depth", {
      oldValue: `depth ${depth}`,
      newValue: `depth ${depth}`,
      message: `Schema nesting reached the limit of ${MAX_SCHEMA_DEPTH}, so deeper changes were not compared.`,
    });
    return;
  }
  const compositions = COMPOSITION_KEYWORDS.filter((key) => key in a || key in b);
  if (!structurallyEqual(a.discriminator, b.discriminator)) compositions.push("discriminator");
  if (compositions.length > 0) {
    report("schema.composition", {
      oldValue: show(compositions),
      newValue: show(compositions),
      message: `Schema uses ${compositions.join(", ")}, which is not analysed. The change was not classified.`,
    });
    return;
  }

  stack.push([a, b]);
  try {
    compareNode(ctx, a, b, direction, location, meta, depth, stack, oldRaw, newRaw);
  } finally {
    stack.pop();
  }
}

function compareNode(ctx, a, b, direction, location, meta, depth, stack, oldRaw, newRaw) {
  const report = (kind, detail) =>
    record(ctx, {
      kind,
      direction,
      location,
      meta,
      evidenceValues: { old: oldRaw, new: newRaw },
      ...detail,
    });

  compareConstraints(a, b, direction, report);

  if (a.type !== undefined && b.type !== undefined && a.type !== b.type) {
    report("schema.typeChanged", {
      oldValue: show(a.type),
      newValue: show(b.type),
      message: `Type changed from ${a.type} to ${b.type}.`,
    });
  } else if ((a.type === undefined) !== (b.type === undefined)) {
    record(ctx, {
      kind: "unsupported.changed",
      direction,
      location,
      meta: { ...meta, category: "unsupported" },
      evidenceValues: { old: oldRaw, new: newRaw },
      oldValue: show(a.type ?? null),
      newValue: show(b.type ?? null),
      message: `Schema type ${a.type === undefined ? "appeared" : "disappeared"} and requires manual review.`,
    });
  }
  if ((a.format ?? null) !== (b.format ?? null)) {
    report("schema.formatChanged", {
      oldValue: show(a.format ?? null),
      newValue: show(b.format ?? null),
      message: `Format changed from ${a.format ?? "none"} to ${b.format ?? "none"}.`,
    });
  }
  compareEnum(report, a, b);

  const nullableA = a.nullable === true;
  const nullableB = b.nullable === true;
  if (!nullableA && nullableB) {
    report("schema.nullableAdded", {
      oldValue: "not nullable",
      newValue: "nullable",
      message: "The schema now accepts null.",
    });
  }
  if (nullableA && !nullableB) {
    report("schema.nullableRemoved", {
      oldValue: "nullable",
      newValue: "not nullable",
      message: "The schema no longer accepts null.",
    });
  }
  if (
    (a.default !== undefined || b.default !== undefined) &&
    !structurallyEqual(a.default, b.default)
  ) {
    report("schema.defaultChanged", {
      oldValue: show(a.default),
      newValue: show(b.default),
      message: `Default changed from ${show(a.default)} to ${show(b.default)}.`,
    });
  }
  if ((a.description ?? null) !== (b.description ?? null)) {
    report("schema.documentation", {
      oldValue: show(a.description ?? null),
      newValue: show(b.description ?? null),
      message: "The schema description changed.",
    });
  }

  comparePropertiesAndRequired(ctx, a, b, direction, location, meta, depth, stack, report);

  if (a.items !== undefined || b.items !== undefined) {
    if ((a.items === undefined) !== (b.items === undefined)) {
      // Items gained or lost entirely: there is no pair to compare, so it is reported as unanalysed.
      report("schema.itemsPresence", {
        oldValue: a.items === undefined ? "no items" : "items",
        newValue: b.items === undefined ? "no items" : "items",
        message: "Array items were added or removed, which is not classified.",
      });
    } else {
      walk(ctx, a.items, b.items, direction, `${location}/items`, meta, depth + 1, stack);
    }
  }
}

function compareEnum(report, a, b) {
  const enumA = Array.isArray(a.enum) ? a.enum : null;
  const enumB = Array.isArray(b.enum) ? b.enum : null;
  if (enumA && enumB) {
    for (const value of enumA) {
      if (!enumB.some((other) => structurallyEqual(value, other))) {
        report("schema.enumValueRemoved", {
          oldValue: show(value),
          newValue: "(absent)",
          message: `Enum value ${show(value)} was removed.`,
        });
      }
    }
    for (const value of enumB) {
      if (!enumA.some((other) => structurallyEqual(value, other))) {
        report("schema.enumValueAdded", {
          oldValue: "(absent)",
          newValue: show(value),
          message: `Enum value ${show(value)} was added.`,
        });
      }
    }
  } else if (!enumA && enumB) {
    report("schema.enumConstraintAdded", {
      oldValue: "no enum",
      newValue: show(enumB),
      message: "An enum constraint was added to the schema.",
    });
  } else if (enumA && !enumB) {
    report("schema.enumConstraintRemoved", {
      oldValue: show(enumA),
      newValue: "no enum",
      message: "The enum constraint was removed from the schema.",
    });
  }
}

function comparePropertiesAndRequired(ctx, a, b, direction, location, meta, depth, stack, report) {
  const requiredA = new Set(Array.isArray(a.required) ? a.required : []);
  const requiredB = new Set(Array.isArray(b.required) ? b.required : []);
  const propsA = isPlainObject(a.properties) ? a.properties : {};
  const propsB = isPlainObject(b.properties) ? b.properties : {};
  const names = [...new Set([...Object.keys(propsA), ...Object.keys(propsB)])];

  for (const name of names) {
    const oldProp = Object.hasOwn(propsA, name) ? propsA[name] : undefined;
    const newProp = Object.hasOwn(propsB, name) ? propsB[name] : undefined;
    const childLocation = `${location}/properties/${pointerEscape(name)}`;
    const label = `Property ${name}`;

    if (oldProp !== undefined && newProp === undefined) {
      report("schema.propertyRemoved", {
        oldValue: show(typeLabel(oldProp)),
        newValue: "(absent)",
        location: childLocation,
        evidenceValues: { old: oldProp, new: undefined },
        message: `${label} was removed.`,
      });
    } else if (oldProp === undefined && newProp !== undefined) {
      const kind = requiredB.has(name) ? "schema.propertyAddedRequired" : "schema.propertyAdded";
      report(kind, {
        oldValue: "(absent)",
        newValue: show(typeLabel(newProp)),
        location: childLocation,
        evidenceValues: { old: undefined, new: newProp },
        message: requiredB.has(name)
          ? `${label} was added as required.`
          : `${label} was added as optional.`,
      });
    } else {
      const wasRequired = requiredA.has(name);
      const isRequired = requiredB.has(name);
      if (!wasRequired && isRequired) {
        report("schema.propertyBecameRequired", {
          oldValue: "optional",
          newValue: "required",
          location: childLocation,
          message: `${label} became required.`,
        });
      }
      if (wasRequired && !isRequired) {
        report("schema.propertyBecameOptional", {
          oldValue: "required",
          newValue: "optional",
          location: childLocation,
          message: `${label} became optional.`,
        });
      }
      walk(ctx, oldProp, newProp, direction, childLocation, meta, depth + 1, stack);
    }
  }
}

function typeLabel(schemaRaw) {
  return isPlainObject(schemaRaw) && typeof schemaRaw.type === "string" ? schemaRaw.type : "object";
}

function record(ctx, { kind, direction, location, meta, oldValue, newValue, message, ...rest }) {
  ctx.changes.push({
    kind,
    direction,
    category: rest.category ?? "schema",
    method: meta.method ?? null,
    path: meta.path,
    location,
    oldValue,
    newValue,
    message,
    required: rest.required,
    in: rest.in,
    evidenceValues: rest.evidenceValues,
    keyword: rest.keyword,
  });
}
