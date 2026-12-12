import { METHODS } from "./constants.js";
import { resolveNode } from "./resolve.js";
import { createSchemaContext, diffSchemas } from "./schemaDiff.js";
import { isPlainObject, pointerEscape, structurallyEqual } from "./util.js";

/**
 * Walks two parsed OpenAPI 3.0 documents and returns raw differences. Each raw difference has a
 * `kind` and a `direction`. Severity is not decided here; classify.js does that. No side effects.
 */
export function diffDocuments(oldDoc, newDoc) {
  const changes = [];
  const ctx = createSchemaContext(oldDoc, newDoc, changes);
  const oldPaths = isPlainObject(oldDoc.paths) ? oldDoc.paths : {};
  const newPaths = isPlainObject(newDoc.paths) ? newDoc.paths : {};
  const pairs = buildPathPairs(oldPaths, newPaths, changes);

  for (const { oldPath, newPath, path, paramRenameMap } of pairs) {
    const base = `#/paths/${pointerEscape(path)}`;
    const oldRaw = oldPath !== null ? oldPaths[oldPath] : undefined;
    const newRaw = newPath !== null ? newPaths[newPath] : undefined;
    const oldItem = oldRaw ? resolveNode(ctx.oldRoot, oldRaw) : undefined;
    const newItem = newRaw ? resolveNode(ctx.newRoot, newRaw) : undefined;

    if (oldItem && !newItem) {
      const count = operationsOf(oldItem).length;
      if (count > 0) {
        changes.push(
          raw({
            kind: "path.removed",
            category: "path",
            path,
            location: base,
            evidenceValues: {
              old: oldRaw?.$ref ? oldRaw : operationSummaries(oldItem),
              new: undefined,
            },
            message: `Path ${path} was removed with ${count} operation(s).`,
          }),
        );
      }
      continue;
    }
    if (!oldItem && newItem) {
      if (operationsOf(newItem).length > 0) {
        changes.push(
          raw({
            kind: "path.added",
            category: "path",
            path,
            location: base,
            evidenceValues: {
              old: undefined,
              new: newRaw?.$ref ? newRaw : operationSummaries(newItem),
            },
            message: `Path ${path} was added.`,
          }),
        );
      }
      continue;
    }

    if (oldItem && newItem) {
      compareUnsupported(ctx, "path servers", oldItem.servers, newItem.servers, `${base}/servers`, {
        path,
      });
    }

    for (const method of METHODS) {
      const oldOp = isPlainObject(oldItem?.[method]) ? oldItem[method] : undefined;
      const newOp = isPlainObject(newItem?.[method]) ? newItem[method] : undefined;
      const opBase = `${base}/${method}`;
      if (oldOp && !newOp) {
        changes.push(
          raw({
            kind: "operation.removed",
            category: "operation",
            method,
            path,
            location: opBase,
            evidenceValues: { old: operationSummary(method, oldOp), new: undefined },
            message: `${method.toUpperCase()} ${path} was removed.`,
          }),
        );
      } else if (!oldOp && newOp) {
        changes.push(
          raw({
            kind: "operation.added",
            category: "operation",
            method,
            path,
            location: opBase,
            evidenceValues: { old: undefined, new: operationSummary(method, newOp) },
            message: `${method.toUpperCase()} ${path} was added.`,
          }),
        );
      } else if (oldOp && newOp) {
        const start = changes.length;
        compareOperation(
          ctx,
          { method, path, base: opBase, oldPath: oldPath ?? path, paramRenameMap },
          oldItem,
          newItem,
          oldOp,
          newOp,
        );
        preserveContainerReferences(ctx, start, oldRaw, newRaw);
      }
    }
  }

  compareUnsupported(ctx, "servers", oldDoc.servers, newDoc.servers, "#/servers");
  compareUnsupported(ctx, "webhooks", oldDoc.webhooks, newDoc.webhooks, "#/webhooks");
  compareUnsupported(ctx, "security", oldDoc.security, newDoc.security, "#/security");
  compareUnsupported(ctx, "tags", oldDoc.tags, newDoc.tags, "#/tags");
  compareUnsupported(
    ctx,
    "externalDocs",
    oldDoc.externalDocs,
    newDoc.externalDocs,
    "#/externalDocs",
  );
  for (const key of ["callbacks", "links", "securitySchemes"]) {
    compareUnsupported(
      ctx,
      `components.${key}`,
      oldDoc.components?.[key],
      newDoc.components?.[key],
      `#/components/${key}`,
    );
  }
  const extKeys = new Set([
    ...Object.keys(oldDoc).filter((k) => k.startsWith("x-")),
    ...Object.keys(newDoc).filter((k) => k.startsWith("x-")),
  ]);
  for (const key of extKeys) {
    compareUnsupported(ctx, key, oldDoc[key], newDoc[key], `#/${pointerEscape(key)}`);
  }
  if (changes.length === 0 && !safeStructurallyEqual(oldDoc.info, newDoc.info)) {
    changes.push(
      raw({
        kind: "operation.documented",
        category: "operation",
        path: "(document)",
        location: "#/info",
        evidenceValues: { old: oldDoc.info, new: newDoc.info },
        message: "Document info metadata changed.",
      }),
    );
  }
  return changes;
}

function normalizeTemplate(path) {
  return path.replace(/\{[^}]+\}/g, "{}");
}

function extractTemplateParams(path) {
  return [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
}

function buildPathPairs(oldPaths, newPaths, changes) {
  const oldKeys = Object.keys(oldPaths);
  const newKeys = Object.keys(newPaths);
  const newSet = new Set(newKeys);
  const oldSet = new Set(oldKeys);
  const pairs = [];

  for (const path of oldKeys) {
    if (newSet.has(path)) {
      pairs.push({ oldPath: path, newPath: path, path, paramRenameMap: null });
    }
  }

  const unmatchedOld = oldKeys.filter((p) => !newSet.has(p));
  const unmatchedNew = newKeys.filter((p) => !oldSet.has(p));

  const groupByNorm = (list) => {
    const map = new Map();
    for (const p of list) {
      const norm = normalizeTemplate(p);
      if (!map.has(norm)) map.set(norm, []);
      map.get(norm).push(p);
    }
    return map;
  };
  const oldGroups = groupByNorm(unmatchedOld);
  const newGroups = groupByNorm(unmatchedNew);
  const matchedOld = new Set();
  const matchedNew = new Set();

  for (const [norm, olds] of oldGroups) {
    const news = newGroups.get(norm);
    if (!news) continue;
    if (olds.length === 1 && news.length === 1) {
      const oldPath = olds[0];
      const newPath = news[0];
      matchedOld.add(oldPath);
      matchedNew.add(newPath);
      const oldParams = extractTemplateParams(oldPath);
      const newParams = extractTemplateParams(newPath);
      const renameMap = new Map();
      oldParams.forEach((name, idx) => {
        if (newParams[idx] && newParams[idx] !== name) {
          renameMap.set(name, newParams[idx]);
        }
      });
      changes.push(
        raw({
          kind: "unsupported.changed",
          category: "unsupported",
          path: newPath,
          location: `#/paths/${pointerEscape(newPath)}`,
          evidenceValues: { old: oldPath, new: newPath },
          message: `Path template parameters changed from ${oldPath} to ${newPath}, which may affect generated SDKs and signatures.`,
        }),
      );
      pairs.push({ oldPath, newPath, path: newPath, paramRenameMap: renameMap });
    } else {
      changes.push(
        raw({
          kind: "unsupported.changed",
          category: "unsupported",
          path: olds[0],
          location: `#/paths/${pointerEscape(olds[0])}`,
          evidenceValues: { old: olds, new: news },
          message: `Ambiguous path template normalization for ${norm} requires manual review.`,
        }),
      );
    }
  }

  for (const oldPath of unmatchedOld) {
    if (!matchedOld.has(oldPath)) {
      pairs.push({ oldPath, newPath: null, path: oldPath, paramRenameMap: null });
    }
  }
  for (const newPath of unmatchedNew) {
    if (!matchedNew.has(newPath)) {
      pairs.push({ oldPath: null, newPath, path: newPath, paramRenameMap: null });
    }
  }
  return pairs;
}

function compareUnsupported(ctx, label, oldValue, newValue, location, meta = {}) {
  if (oldValue === undefined && newValue === undefined) {
    return;
  }
  if (!structurallyEqual(oldValue, newValue)) {
    ctx.changes.push(
      raw({
        kind: "unsupported.changed",
        category: "unsupported",
        method: meta.method ?? null,
        path: meta.path ?? "(document)",
        location,
        evidenceValues: { old: oldValue, new: newValue },
        message: `Unsupported construct ${label} changed and requires manual review.`,
      }),
    );
  }
}

function operationsOf(pathItem) {
  return METHODS.filter((method) => isPlainObject(pathItem[method]));
}

function operationSummary(method, op) {
  return {
    method,
    operationId: op.operationId,
    summary: op.summary,
    parameters: (op.parameters ?? []).map((p) => p.name ?? p.$ref),
    responses: Object.keys(op.responses ?? {}),
  };
}

function operationSummaries(item) {
  return operationsOf(item).map((method) => operationSummary(method, item[method]));
}

function raw(fields) {
  return { direction: null, method: null, ...fields };
}

function preserveContainerReferences(ctx, start, oldValue, newValue) {
  for (const change of ctx.changes.slice(start)) {
    if (!change.evidenceValues) continue;
    if (oldValue?.$ref) change.evidenceValues.old = oldValue;
    if (newValue?.$ref) change.evidenceValues.new = newValue;
  }
}

function compareOperation(ctx, meta, oldItem, newItem, oldOp, newOp) {
  const { method, path, base, oldPath, paramRenameMap } = meta;
  compareParameters(
    ctx,
    meta,
    collectParameters(ctx.oldRoot, oldItem, oldOp, oldPath ?? path, base, paramRenameMap),
    collectParameters(ctx.newRoot, newItem, newOp, path, base, null),
  );
  compareRequestBody(
    ctx,
    meta,
    resolveNode(ctx.oldRoot, oldOp.requestBody),
    resolveNode(ctx.newRoot, newOp.requestBody),
    oldOp.requestBody,
    newOp.requestBody,
  );
  compareResponses(ctx, meta, oldOp.responses, newOp.responses);
  compareUnsupported(ctx, "callbacks", oldOp.callbacks, newOp.callbacks, `${base}/callbacks`, meta);
  compareUnsupported(ctx, "security", oldOp.security, newOp.security, `${base}/security`, meta);
  compareUnsupported(
    ctx,
    "operation servers",
    oldOp.servers,
    newOp.servers,
    `${base}/servers`,
    meta,
  );
  compareUnsupported(
    ctx,
    "operationId",
    oldOp.operationId,
    newOp.operationId,
    `${base}/operationId`,
    meta,
  );
  compareUnsupported(
    ctx,
    "deprecated",
    oldOp.deprecated,
    newOp.deprecated,
    `${base}/deprecated`,
    meta,
  );

  const documented =
    oldOp.summary !== newOp.summary ||
    oldOp.description !== newOp.description ||
    !structurallyEqual(oldOp.tags ?? [], newOp.tags ?? []);
  if (documented) {
    ctx.changes.push(
      raw({
        kind: "operation.documented",
        category: "operation",
        method,
        path,
        location: base,
        evidenceValues: {
          old: operationSummary(method, oldOp),
          new: operationSummary(method, newOp),
        },
        message: `Documentation changed for ${method.toUpperCase()} ${path}.`,
      }),
    );
  }
}

/**
 * Merges path-level and operation-level parameters. Operation-level entries override path-level
 * entries with the same location and name. Each entry records where it was declared.
 */
function collectParameters(root, pathItem, op, path, base, paramRenameMap = null) {
  const map = new Map();
  const sources = [
    { list: pathItem.parameters, prefix: `#/paths/${pointerEscape(path)}/parameters` },
    { list: op.parameters, prefix: `${base}/parameters` },
  ];
  for (const { list, prefix } of sources) {
    if (!Array.isArray(list)) {
      continue;
    }
    list.forEach((entry, index) => {
      const param = resolveNode(root, entry);
      if (!isPlainObject(param) || typeof param.name !== "string" || typeof param.in !== "string") {
        return;
      }
      const mappedName =
        param.in === "path" && paramRenameMap?.has(param.name)
          ? paramRenameMap.get(param.name)
          : param.name;
      const key = JSON.stringify([param.in, mappedName]);
      const location = `${prefix}/${index}`;
      map.set(key, { param, original: entry, location, index });
    });
  }
  return map;
}

function compareParameters(ctx, meta, oldParams, newParams) {
  const { method, path } = meta;
  for (const [key, oldEntry] of oldParams) {
    const newEntry = newParams.get(key);
    const { param } = oldEntry;
    if (!newEntry) {
      ctx.changes.push(
        raw({
          kind: "parameter.removed",
          category: "parameter",
          method,
          path,
          in: param.in,
          location: oldEntry.location ?? meta.base,
          evidenceValues: { old: oldEntry.original, new: undefined },
          message: `Parameter ${param.name} (${param.in}) was removed.`,
        }),
      );
      continue;
    }
    const wasRequired = param.required === true;
    const isRequired = newEntry.param.required === true;
    const location = newEntry.location ?? meta.base;
    if (!wasRequired && isRequired) {
      ctx.changes.push(
        raw({
          kind: "parameter.becameRequired",
          category: "parameter",
          method,
          path,
          location,
          evidenceValues: { old: oldEntry.original, new: newEntry.original },
          message: `Parameter ${param.name} (${param.in}) became required.`,
        }),
      );
    } else if (wasRequired && !isRequired) {
      ctx.changes.push(
        raw({
          kind: "parameter.becameOptional",
          category: "parameter",
          method,
          path,
          location,
          evidenceValues: { old: oldEntry.original, new: newEntry.original },
          message: `Parameter ${param.name} (${param.in}) became optional.`,
        }),
      );
    }
    if (param.schema !== undefined || newEntry.param.schema !== undefined) {
      const start = ctx.changes.length;
      diffSchemas(ctx, param.schema, newEntry.param.schema, "request", `${location}/schema`, {
        method,
        path,
        category: "parameter",
      });
      preserveContainerReferences(ctx, start, oldEntry.original, newEntry.original);
    }
    for (const field of ["style", "explode", "allowReserved", "allowEmptyValue", "content"]) {
      if (!safeStructurallyEqual(param[field], newEntry.param[field])) {
        ctx.changes.push(
          raw({
            kind: "unsupported.changed",
            category: "unsupported",
            method,
            path,
            location: `${location}/${field}`,
            evidenceValues: { old: param[field], new: newEntry.param[field] },
            message: `Parameter ${param.name} (${param.in}) serialization (${field}) changed and requires manual review.`,
          }),
        );
      }
    }
  }
  for (const [key, newEntry] of newParams) {
    if (!oldParams.has(key)) {
      const { param } = newEntry;
      const required = param.required === true || param.in === "path";
      ctx.changes.push(
        raw({
          kind: "parameter.added",
          category: "parameter",
          method,
          path,
          in: param.in,
          required,
          evidenceValues: { old: undefined, new: newEntry.original },
          location: newEntry.location ?? meta.base,
          message: `Parameter ${param.name} (${param.in}) was added${required ? " as required" : " as optional"}.`,
        }),
      );
    }
  }
}

function compareRequestBody(ctx, meta, oldBody, newBody, oldOriginal, newOriginal) {
  const { method, path, base } = meta;
  const location = `${base}/requestBody`;
  if (!oldBody && !newBody) {
    return;
  }
  if (!oldBody && newBody) {
    const required = newBody.required === true;
    ctx.changes.push(
      raw({
        kind: "requestBody.added",
        category: "requestBody",
        method,
        path,
        required,
        location,
        evidenceValues: { old: undefined, new: newOriginal },
        message: `A request body was added${required ? " as required" : ""}.`,
      }),
    );
    return;
  }
  if (oldBody && !newBody) {
    ctx.changes.push(
      raw({
        kind: "requestBody.removed",
        category: "requestBody",
        method,
        path,
        location,
        evidenceValues: { old: oldOriginal, new: undefined },
        message: "The request body was removed.",
      }),
    );
    return;
  }
  if (oldBody.required !== true && newBody.required === true) {
    ctx.changes.push(
      raw({
        kind: "requestBody.becameRequired",
        category: "requestBody",
        method,
        path,
        location,
        evidenceValues: { old: oldOriginal, new: newOriginal },
        message: "The request body became required.",
      }),
    );
  }
  if (oldBody.required === true && newBody.required !== true) {
    ctx.changes.push(
      raw({
        kind: "requestBody.becameOptional",
        category: "requestBody",
        method,
        path,
        location,
        evidenceValues: { old: oldOriginal, new: newOriginal },
        message: "The request body became optional.",
      }),
    );
  }
  const start = ctx.changes.length;
  compareContent(ctx, meta, oldBody.content, newBody.content, "request", location, "requestBody");
  preserveContainerReferences(ctx, start, oldOriginal, newOriginal);
}

function compareResponses(ctx, meta, oldResponses, newResponses) {
  const { method, path, base } = meta;
  const oldMap = isPlainObject(oldResponses) ? oldResponses : {};
  const newMap = isPlainObject(newResponses) ? newResponses : {};
  const codes = [...new Set([...Object.keys(oldMap), ...Object.keys(newMap)])];
  for (const code of codes) {
    const location = `${base}/responses/${pointerEscape(code)}`;
    const hasOld = Object.hasOwn(oldMap, code);
    const hasNew = Object.hasOwn(newMap, code);
    if (hasOld && !hasNew) {
      ctx.changes.push(
        raw({
          kind: "response.removed",
          category: "response",
          method,
          path,
          location,
          evidenceValues: { old: oldMap[code], new: undefined },
          message: `Response ${code} was removed.`,
        }),
      );
    } else if (!hasOld && hasNew) {
      ctx.changes.push(
        raw({
          kind: "response.added",
          category: "response",
          method,
          path,
          location,
          evidenceValues: { old: undefined, new: newMap[code] },
          message: `Response ${code} was added.`,
        }),
      );
    } else {
      const oldResponse = resolveNode(ctx.oldRoot, oldMap[code]);
      const newResponse = resolveNode(ctx.newRoot, newMap[code]);
      if (isPlainObject(oldResponse) && isPlainObject(newResponse)) {
        const start = ctx.changes.length;
        const oldHeaders = isPlainObject(oldResponse.headers) ? oldResponse.headers : {};
        const newHeaders = isPlainObject(newResponse.headers) ? newResponse.headers : {};
        for (const name of new Set([...Object.keys(oldHeaders), ...Object.keys(newHeaders)])) {
          const hasOldH = Object.hasOwn(oldHeaders, name);
          const hasNewH = Object.hasOwn(newHeaders, name);
          const headerLoc = `${location}/headers/${pointerEscape(name)}`;
          if (hasOldH !== hasNewH) {
            ctx.changes.push(
              raw({
                kind: "unsupported.changed",
                category: "unsupported",
                method,
                path,
                location: headerLoc,
                evidenceValues: { old: oldHeaders[name], new: newHeaders[name] },
                message: `Response header ${name} was ${hasNewH ? "added" : "removed"} and requires manual review.`,
              }),
            );
            continue;
          }
          const oldHeader = resolveNode(ctx.oldRoot, oldHeaders[name]);
          const newHeader = resolveNode(ctx.newRoot, newHeaders[name]);
          if (oldHeader?.schema !== undefined || newHeader?.schema !== undefined) {
            diffSchemas(
              ctx,
              oldHeader?.schema,
              newHeader?.schema,
              "response",
              `${headerLoc}/schema`,
              { method, path, category: "response" },
            );
          }
          for (const field of [
            "required",
            "style",
            "explode",
            "allowReserved",
            "deprecated",
            "content",
          ]) {
            if (!safeStructurallyEqual(oldHeader?.[field], newHeader?.[field])) {
              compareUnsupported(
                ctx,
                `header ${name} (${field})`,
                oldHeader?.[field],
                newHeader?.[field],
                `${headerLoc}/${field}`,
                meta,
              );
            }
          }
        }
        compareContent(
          ctx,
          meta,
          oldResponse.content,
          newResponse.content,
          "response",
          location,
          "response",
        );
        preserveContainerReferences(ctx, start, oldMap[code], newMap[code]);
      }
    }
  }
}

/**
 * Compares media types. Only application/json schemas are walked. Other media types are compared
 * by presence alone, as the blueprint specifies.
 */
function compareContent(ctx, meta, oldContent, newContent, direction, location, category) {
  const { method, path } = meta;
  const oldMap = isPlainObject(oldContent) ? oldContent : {};
  const newMap = isPlainObject(newContent) ? newContent : {};
  const types = [...new Set([...Object.keys(oldMap), ...Object.keys(newMap)])];
  for (const type of types) {
    const hasOld = Object.hasOwn(oldMap, type);
    const hasNew = Object.hasOwn(newMap, type);
    const typeLocation = `${location}/content/${pointerEscape(type)}`;
    if (hasOld && !hasNew) {
      ctx.changes.push(
        raw({
          kind: "mediaType.removed",
          category,
          method,
          path,
          location: typeLocation,
          evidenceValues: { old: oldMap[type], new: undefined },
          message: `Media type ${type} was removed.`,
        }),
      );
    } else if (!hasOld && hasNew) {
      ctx.changes.push(
        raw({
          kind: "mediaType.added",
          category,
          method,
          path,
          location: typeLocation,
          evidenceValues: { old: undefined, new: newMap[type] },
          message: `Media type ${type} was added.`,
        }),
      );
    } else if (type === "application/json") {
      diffSchemas(
        ctx,
        oldMap[type]?.schema,
        newMap[type]?.schema,
        direction,
        `${typeLocation}/schema`,
        { method, path, category },
      );
    } else if (oldMap[type]?.schema !== undefined || newMap[type]?.schema !== undefined) {
      const oldSchema = resolveNode(ctx.oldRoot, oldMap[type]?.schema);
      const newSchema = resolveNode(ctx.newRoot, newMap[type]?.schema);
      if (!safeStructurallyEqual(oldSchema, newSchema)) {
        ctx.changes.push(
          raw({
            kind: "unsupported.changed",
            category: "unsupported",
            method,
            path,
            location: `${typeLocation}/schema`,
            evidenceValues: { old: oldMap[type]?.schema, new: newMap[type]?.schema },
            message: `Schema for non-JSON media type ${type} changed and requires manual review.`,
          }),
        );
      }
    }
  }
}

/** Cycle-safe structural equality for resolved OpenAPI nodes that may contain recursive $refs. */
function safeStructurallyEqual(a, b, seen = new WeakMap()) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return false;
  }
  const seenForA = seen.get(a);
  if (seenForA?.has(b)) return true;
  if (seenForA) seenForA.add(b);
  else seen.set(a, new Set([b]));

  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    return a.every((item, index) => safeStructurallyEqual(item, b[index], seen));
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => Object.hasOwn(b, key) && safeStructurallyEqual(a[key], b[key], seen));
}
