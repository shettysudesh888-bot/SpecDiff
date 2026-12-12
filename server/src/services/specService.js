import { Spec } from "../models/Spec.js";
import { parseSpecText } from "../engine/parseSpec.js";
import { assertNoExternalRefs } from "../engine/refGuard.js";
import { validateSpec } from "../engine/validateSpec.js";
import { AppError } from "../utils/errors.js";
import { ensureDatabase } from "../middleware/requireDatabase.js";
import { sha256Hex } from "../utils/hash.js";
import { pageInfo, pageWindow } from "../utils/pagination.js";

/**
 * Stores one uploaded spec. Order of checks: reference scan on the raw text, parse, reference scan
 * on the document, then version and structure. Only a valid file reaches the duplicate lookup and
 * the write. Nothing is stored unless every check passes.
 */
export async function uploadSpec({ apiName, versionLabel, buffer }) {
  if (buffer.length === 0) {
    throw new AppError(400, "VALIDATION_FAILED", "The uploaded file is empty.", []);
  }
  const text = buffer.toString("utf8");
  const { format, doc } = parseSpecText(text);
  assertNoExternalRefs(text, doc);
  const { openapiVersion } = await validateSpec(doc);

  // Validation runs first, so an invalid file never needs a database round trip.
  ensureDatabase();
  const contentHash = sha256Hex(buffer);
  const existing = await Spec.findOne({ apiName, contentHash });
  if (existing) {
    return { spec: existing, created: false };
  }

  try {
    const spec = await Spec.create({
      apiName,
      versionLabel,
      contentHash,
      format,
      openapiVersion,
      documentJson: JSON.stringify(doc),
    });
    return { spec, created: true };
  } catch (error) {
    // A concurrent upload of the same bytes won the race. Return the stored spec.
    if (error?.code === 11000) {
      const spec = await Spec.findOne({ apiName, contentHash });
      return { spec, created: false };
    }
    throw error;
  }
}

export async function listSpecs({ apiName, page, limit }) {
  const filter = { apiName };
  const { skip, limit: take } = pageWindow({ page, limit });
  const [items, total] = await Promise.all([
    Spec.find(filter).sort({ createdAt: -1 }).skip(skip).limit(take).select("-documentJson").lean(),
    Spec.countDocuments(filter),
  ]);
  return { items: items.map(toSpecDto), ...pageInfo({ page, limit, total }) };
}

export async function getSpec(id, { includeDocument = false } = {}) {
  const spec = await Spec.findById(id)
    .select(includeDocument ? "" : "-documentJson")
    .lean();
  if (!spec) {
    throw new AppError(404, "NOT_FOUND", "No spec with that ID exists.");
  }
  return toSpecDto(spec, { includeDocument });
}

export function toSpecDto(spec, { includeDocument = false, versionLabel } = {}) {
  const dto = {
    id: String(spec._id),
    apiName: spec.apiName,
    versionLabel: versionLabel ?? spec.versionLabel,
    format: spec.format,
    openapiVersion: spec.openapiVersion,
    createdAt: spec.createdAt,
  };
  if (includeDocument && spec.documentJson) {
    dto.document = JSON.parse(spec.documentJson);
  }
  return dto;
}
