import { writeFileSync } from "node:fs";
import { ENGINE_VERSION } from "../src/engine/constants.js";
import { RULES } from "../src/engine/rules.js";

const rows = RULES.map(
  (rule) => `| ${rule.id} | ${rule.severity} | ${rule.title} | ${rule.suggestion} |`,
);
const text = [
  "# Rules",
  "",
  `Generated from \`server/src/engine/rules.js\` (Engine ${ENGINE_VERSION}). Includes directional constraint rules, local Path Item reference resolution, non-JSON media-type schema change checks, unsupported construct disclosure (\`SD-U005\`), and path-template normalization.`,
  "",
  "| Rule | Severity | Title | Suggestion |",
  "| --- | --- | --- | --- |",
  ...rows,
  "",
  "## Coverage limitations",
  "",
  "Schema composition (`allOf`, `oneOf`, `anyOf`, `not`), `discriminator`, array `items` presence changes, `readOnly`, `writeOnly`, `deprecated`, `xml`, `pattern`, `multipleOf`, non-JSON media-type schema changes, `servers`, `operationId`, parameter serialization options, response header additions/removals/non-schema changes, and unknown schema keywords are reported as `unanalysed` (`Needs review`) for manual verification. Multipart `encoding` objects inside media types are not currently compared by the engine. A verdict reflects only the rules SpecDiff analyses and does not guarantee literal document identity or runtime compatibility.",
  "",
].join("\n");
writeFileSync(new URL("../../docs/rules.md", import.meta.url), text);
