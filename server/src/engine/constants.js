/** Version of the rules table. Changing a rule means bumping this value, so old results stay explainable. */
export const ENGINE_VERSION = "1.5.0";

export function verdictScope(version) {
  return `This verdict covers only the rules and constructs SpecDiff analyses (engine version ${version}). Constructs listed as not analysed, unanalysed changes, runtime behaviour, client code, and undocumented behaviour are outside this verdict. A Compatible verdict is not a guarantee that existing clients will work.`;
}

/** HTTP methods that can appear as keys of a path item, in the order the engine visits them. */
export const METHODS = ["get", "put", "post", "delete", "patch", "head", "options"];

export const SEVERITIES = ["breaking", "risky", "unanalysed", "safe"];

/** Sort order used for change lists: breaking first, safe last. */
export const SEVERITY_RANK = { breaking: 0, risky: 1, unanalysed: 2, safe: 3 };

/** Schema recursion stops here and the change is reported as SD-U002. */
export const MAX_SCHEMA_DEPTH = 50;

/** Upper bound on schema pairs compared in one run. Protects against reference-expansion blow-ups. */
export const MAX_SCHEMA_COMPARISONS = 100000;

/** Longest stored text value (oldValue, newValue, message, suggestion, path, location). */
export const MAX_TEXT_LENGTH = 500;
