import { AppError } from "../utils/errors.js";
import { parseOrThrow } from "../middleware/validate.js";
import { uploadFields, idParams, specListQuery } from "../validation/schemas.js";
import { getSpec, listSpecs, toSpecDto, uploadSpec } from "../services/specService.js";

const ALLOWED_EXTENSION = /\.(json|ya?ml)$/i;

export async function uploadSpecHandler(req, res) {
  const { apiName, versionLabel } = parseOrThrow(uploadFields, req.body ?? {});
  const file = req.file;
  if (!file) {
    throw new AppError(
      400,
      "VALIDATION_FAILED",
      "Upload exactly one spec file in the spec field.",
      [],
    );
  }
  if (!ALLOWED_EXTENSION.test(file.originalname)) {
    throw new AppError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Only .json, .yaml and .yml files are accepted.",
      [],
    );
  }
  const { spec, created } = await uploadSpec({ apiName, versionLabel, buffer: file.buffer });
  res.status(created ? 201 : 200).json(toSpecDto(spec, { versionLabel }));
}

export async function listSpecsHandler(req, res) {
  const query = parseOrThrow(specListQuery, req.validatedQuery);
  res.json(await listSpecs(query));
}

export async function getSpecHandler(req, res) {
  const { id } = parseOrThrow(idParams, req.validatedParams);
  const includeDocument = req.validatedQuery?.include === "document";
  res.json(await getSpec(id, { includeDocument }));
}
