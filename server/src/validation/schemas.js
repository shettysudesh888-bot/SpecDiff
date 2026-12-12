import { z } from "zod";
import { SEVERITIES } from "../engine/constants.js";
import { SAMPLE_NAMES } from "../services/sampleService.js";

/** Every value a route accepts is described here. Unknown query keys are rejected, so typos fail loudly. */
export const objectId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "must be a 24-character hexadecimal ID");

export const apiName = z
  .string()
  .min(1, "is required")
  .max(100)
  .regex(/^[A-Za-z0-9._-]+$/, "may use letters, digits, dots, underscores and hyphens only");

export const versionLabel = z.string().trim().min(1, "is required").max(50);

const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
};

/** Repeatable query parameter: ?severity=breaking&severity=risky. A single value is wrapped in an array. */
const severityList = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(SEVERITIES)).min(1).optional(),
);
const repeatable = (values) =>
  z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(z.enum(values)).min(1).optional(),
  );

export const uploadFields = z.object({ apiName, versionLabel });

export const specListQuery = z.strictObject({ apiName, ...paging });

export const idParams = z.strictObject({ id: objectId });

/** GET /specs/:id accepts one optional flag. Any other query key is rejected. */
export const specDetailQuery = z.strictObject({ include: z.enum(["document"]).optional() });

/** The report and detail routes take no query parameters. */
export const noQuery = z.strictObject({});

/** Both IDs are required. The same ID twice is allowed: comparing a spec with itself must give zero changes (AC-10). */
export const comparisonBody = z.strictObject({
  oldSpecId: objectId,
  newSpecId: objectId,
  oldVersionLabel: versionLabel.optional(),
  newVersionLabel: versionLabel.optional(),
});

export const comparisonListQuery = z.strictObject({
  apiName: apiName.optional(),
  verdict: repeatable([
    "Breaking",
    "Needs review",
    "Compatible with risks",
    "Compatible",
    "Identical",
    "Pending",
    "Failed",
  ]),
  q: z.string().max(100).optional(),
  ...paging,
});

export const changeListQuery = z.strictObject({
  severity: severityList,
  method: repeatable(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
  path: z.string().max(500).optional(),
  q: z.string().max(200).optional(),
  ...paging,
});

export const sampleParams = z.strictObject({ name: z.enum(SAMPLE_NAMES) });
