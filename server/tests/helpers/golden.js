/** The stable subset of an engine result that the golden file records. Timing is excluded. */
export function goldenText(result) {
  const stable = {
    engineVersion: result.engineVersion,
    verdict: result.verdict,
    summary: result.summary,
    notAnalysed: result.notAnalysed,
    changes: result.changes.map((change) => ({
      ruleId: change.ruleId,
      severity: change.severity,
      category: change.category,
      method: change.method,
      path: change.path,
      location: change.location,
      message: change.message,
      suggestion: change.suggestion,
    })),
  };
  return `${JSON.stringify(stable, null, 2)}\n`;
}
