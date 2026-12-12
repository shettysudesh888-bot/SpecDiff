/** Serialises evidence with bounded output and bounded traversal. */
export function captureEvidence(value, budget = { remaining: 2_000_000 }) {
  if (budget.remaining <= 0)
    return { state: "unavailable", reason: "Evidence budget exhausted for this comparison" };
  if (value === undefined) return { state: "absent" };
  const output = [];
  const ancestors = new Set();
  let length = 0;
  let stored = 0;
  let outputFull = false;
  let nodes = 0;
  let reason = null;
  const stop = {};
  function write(chunk) {
    for (const char of chunk) {
      if (length + char.length > 1_000_000) {
        reason = "character";
        throw stop;
      }
      length += char.length;
      if (!outputFull && stored + char.length <= 8000) {
        output.push(char);
        stored += char.length;
      } else outputFull = true;
    }
  }
  function string(value) {
    write('"');
    for (const char of value) {
      const code = char.charCodeAt(0);
      if (char === '"' || char === "\\") write(`\\${char}`);
      else if (code < 32 || (char.length === 1 && code >= 0xd800 && code <= 0xdfff))
        write(`\\u${code.toString(16).padStart(4, "0")}`);
      else write(char);
    }
    write('"');
  }
  function visit(item, depth) {
    if (budget.remaining <= 0) {
      reason = "comparison-budget";
      throw stop;
    }
    if (nodes >= 5000) {
      reason = "node";
      throw stop;
    }
    nodes += 1;
    budget.remaining -= 1;
    if (depth > 50) {
      reason ??= "depth";
      string("[depth limit]");
      return;
    }
    if (item === null) {
      write("null");
      return;
    }
    if (typeof item === "string") {
      string(item);
      return;
    }
    if (typeof item === "number") {
      if (Number.isFinite(item)) write(String(item));
      else string(String(item));
      return;
    }
    if (typeof item === "boolean") {
      write(String(item));
      return;
    }
    if (item instanceof Date) {
      string(item.toISOString());
      return;
    }
    if (typeof item !== "object") {
      write("null");
      return;
    }
    if (ancestors.has(item)) {
      string("[circular reference]");
      return;
    }
    ancestors.add(item);
    if (Array.isArray(item)) {
      write("[");
      for (let i = 0; i < item.length; i += 1) {
        if (i) write(", ");
        visit(item[i], depth + 1);
      }
      write("]");
    } else {
      write("{");
      let first = true;
      for (const key of Object.keys(item).sort()) {
        const child = item[key];
        if (child === undefined || typeof child === "function" || typeof child === "symbol")
          continue;
        if (!first) write(", ");
        first = false;
        string(key);
        write(": ");
        visit(child, depth + 1);
      }
      write("}");
    }
    ancestors.delete(item);
  }
  try {
    visit(value, 0);
  } catch (error) {
    if (error !== stop) return { state: "unavailable", reason: "Evidence serialisation failed" };
  }
  if (reason === "comparison-budget") {
    return { state: "unavailable", reason: "Evidence budget exhausted for this comparison" };
  }
  const truncated = length > stored || reason !== null;
  return {
    state: value === null ? "null" : "present",
    text: output.join(""),
    truncated,
    originalLength: reason ? null : length,
    lengthCapped: reason === "character",
    ...(reason ? { reason } : truncated ? { reason: "character-limit" } : {}),
  };
}
