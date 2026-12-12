import { renderReport } from "../engine/reportMarkdown.js";
import { AppError } from "../utils/errors.js";
import { allChanges, getComparison } from "./comparisonService.js";

/** Builds the Markdown report. Only completed comparisons can be exported. */
export async function buildReport(comparisonId) {
  const comparison = await getComparison(comparisonId);
  if (comparison.status !== "completed") {
    throw new AppError(
      409,
      "COMPARISON_NOT_COMPLETE",
      "The report is available only after the comparison completes.",
      [],
    );
  }
  const changes = await allChanges(comparisonId);
  return renderReport({ comparison, changes });
}
