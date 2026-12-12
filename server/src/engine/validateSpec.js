import SwaggerParser from "swagger-parser";
import { AppError } from "../utils/errors.js";
import { pointerLookup } from "./resolve.js";
import { findRefValuesInDocument } from "./refGuard.js";

const SUPPORTED_VERSION = /^3\.0\.\d+$/;
const MAX_MESSAGES = 5;

/**
 * Checks the OpenAPI version and structure. Local references are checked for existence first,
 * because the structural validator would otherwise report them with less context.
 */
export async function validateSpec(doc) {
  if (doc.openapi === undefined) {
    throw new AppError(422, "SPEC_INVALID", "The document has no openapi version field.", []);
  }
  const version = String(doc.openapi);
  if (!SUPPORTED_VERSION.test(version)) {
    throw new AppError(
      422,
      "SPEC_UNSUPPORTED_VERSION",
      `Only OpenAPI 3.0.x documents are supported. Found openapi ${version}.`,
      [],
    );
  }

  for (const ref of findRefValuesInDocument(doc)) {
    if (pointerLookup(doc, ref) === undefined) {
      throw new AppError(
        422,
        "SPEC_INVALID",
        `Reference ${ref} does not point to anything in this document.`,
        [ref],
      );
    }
  }

  try {
    // The validator receives a copy, because it may rewrite the object it is given.
    // External reference resolution is explicitly disabled.
    await SwaggerParser.validate(structuredClone(doc), { resolve: { external: false } });
  } catch (error) {
    throw new AppError(
      422,
      "SPEC_INVALID",
      "The document does not match the OpenAPI 3.0 structure.",
      collectMessages(error),
    );
  }
  return { openapiVersion: version };
}

/** Returns the first few validator messages, with the location when the validator gives one. */
export function collectMessages(error) {
  const details = Array.isArray(error?.details) ? error.details : [];
  const messages =
    details.length > 0
      ? details.map((item) =>
          item.instancePath ? `${item.instancePath} ${item.message}` : item.message,
        )
      : [error?.message ?? "Unknown validation error"];
  return messages.slice(0, MAX_MESSAGES).map(String);
}
