import { parseOrThrow } from "../middleware/validate.js";
import {
  changeListQuery,
  comparisonBody,
  comparisonListQuery,
  idParams,
} from "../validation/schemas.js";
import {
  getComparison,
  getFallbackAdviceChanges,
  listChanges,
  listComparisons,
  runComparison,
  toComparisonDto,
} from "../services/comparisonService.js";
import { buildReport } from "../services/reportService.js";

export async function createComparisonHandler(req, res) {
  const body = parseOrThrow(comparisonBody, req.body ?? {});
  const { comparison, created } = await runComparison(body);
  res.status(created ? 201 : 200).json(toComparisonDto(comparison));
}

export async function listComparisonsHandler(req, res) {
  res.json(await listComparisons(parseOrThrow(comparisonListQuery, req.validatedQuery)));
}

export async function getComparisonHandler(req, res) {
  const { id } = parseOrThrow(idParams, req.validatedParams);
  const comparison = await getComparison(id);
  const fallbackChanges = await getFallbackAdviceChanges(comparison);
  res.json(toComparisonDto(comparison, fallbackChanges));
}

export async function listChangesHandler(req, res) {
  const { id } = parseOrThrow(idParams, req.validatedParams);
  const query = parseOrThrow(changeListQuery, req.validatedQuery);
  res.json(await listChanges(id, query));
}

export async function reportHandler(req, res) {
  const { id } = parseOrThrow(idParams, req.validatedParams);
  const markdown = await buildReport(id);
  res
    .status(200)
    .set({
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="specdiff-report-${id}.md"`,
    })
    .send(markdown);
}
