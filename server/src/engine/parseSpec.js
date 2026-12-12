import { parseDocument } from "yaml";
import { AppError } from "../utils/errors.js";
import { MAX_ALIAS_COUNT } from "./parseLimits.js";

/**
 * Parses JSON or YAML text into a plain object. The format is chosen by the first non-space
 * character, as the blueprint specifies. YAML uses a safe alias limit, so alias expansion attacks
 * are rejected before the document is expanded.
 */
export function parseSpecText(text) {
  const withoutBom = text.replace(/^\u{FEFF}/u, "");
  const format = withoutBom.trimStart().startsWith("{") ? "json" : "yaml";
  const doc = format === "json" ? parseJson(withoutBom) : parseYaml(withoutBom);
  if (!isObject(doc)) {
    throw new AppError(
      400,
      "VALIDATION_FAILED",
      "The file must contain an OpenAPI object at the top level.",
      [],
    );
  }
  return { format, doc };
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    const match = /position (\d+)/.exec(error.message);
    let location = "";
    if (match) {
      const position = Number(match[1]);
      const before = text.slice(0, position);
      const line = before.split("\n").length;
      const column = position - before.lastIndexOf("\n");
      location = ` at line ${line}, column ${column}`;
    }
    throw new AppError(400, "VALIDATION_FAILED", `The JSON file is malformed${location}.`, [
      error.message,
    ]);
  }
}

function parseYaml(text) {
  const document = parseDocument(text, { maxAliasCount: MAX_ALIAS_COUNT, uniqueKeys: true });
  if (document.errors.length > 0) {
    const [first] = document.errors;
    const start = first.linePos?.[0];
    const location = start ? ` at line ${start.line}, column ${start.col}` : "";
    const message = first.message.split("\n")[0];
    throw new AppError(400, "VALIDATION_FAILED", `The YAML file is malformed${location}.`, [
      message,
    ]);
  }
  try {
    return document.toJS({ maxAliasCount: MAX_ALIAS_COUNT });
  } catch (error) {
    throw new AppError(400, "VALIDATION_FAILED", "The YAML file could not be read safely.", [
      error.message.split("\n")[0],
    ]);
  }
}
