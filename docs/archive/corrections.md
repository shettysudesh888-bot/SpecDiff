# Corrections made in the final review

## V3 resource-limit source inventory

The current source declares the following limits. This inventory is not a claim that every boundary test has been completed.

| Limit | Source |
| --- | --- |
| Upload default 1,048,576 bytes | `server/src/config/env.js` (`MAX_UPLOAD_BYTES`); enforced by upload middleware |
| POST rate limit default 60 per 15 minutes | `server/src/config/env.js`; `server/src/middleware/rateLimit.js` |
| Schema depth 50; schema pairs 100,000 | `server/src/engine/constants.js`; `server/src/engine/schemaDiff.js` |
| Reference hops 20 | `server/src/engine/resolve.js` |
| YAML aliases 100 | `server/src/engine/parseLimits.js`; `server/src/engine/parseSpec.js` |
| Inserts in batches of 500; stale pending after 10 minutes | `server/src/services/comparisonService.js` |
| Evidence output 8,000 characters; depth 50; 5,000 nodes; measurement 1,000,000 | `server/src/engine/evidence.js` |
| Evidence comparison budget 2,000,000 nodes | `server/src/engine/index.js`; `server/src/engine/evidence.js` |
| Other text 500 characters | `server/src/engine/constants.js`; `server/src/services/comparisonService.js` |
| Client diff 400 lines per side | `client/src/lib/lineDiff.js` |

Each item names the blueprint requirement it addresses. Items are grouped by area.

## Engine

- **Array items added or removed were silently skipped.** Now reported as SD-U003 (unanalysed), so the verdict is Needs review and the change is never hidden. The rule is in `rules.js`, the classifier maps it, and tests cover both directions.
- **`discriminator` and uncompared validation keywords were not reported.** The not-analysed list now names them, as the blueprint requires ("the report states what was not analysed"). `maxLength`, `pattern`, `minimum` and similar are named when present.
- Verified, unchanged: the rule mapping for all 30 rules matches the blueprint table, direction-aware mapping is correct, cycles and the depth limit behave as specified, identical specs return zero changes.

## Server

- **The server exited when MongoDB was unreachable at startup.** This contradicted T-27 and the degraded-health requirement. It now starts, reports 503 from health, returns 503 `DATABASE_UNAVAILABLE` from data routes, and retries every 15 seconds. Verified by running `server.js` against an unreachable database.
- **Unknown query keys were rejected only on some routes.** Every read route now validates its query strictly, before the database is consulted. `GET /specs/:id` accepts only `include=document`.
- **`GET /api/specs` validation order:** the list route validates before the database, so a bad request gets 400 even when the database is down.
- **Stack traces were logged outside production.** Now logged only in development, as the blueprint states. Expected 503 responses are no longer logged as errors.
- **`completedAt` and `ruleTitle` were missing from responses.** Added, so the report header and the detail panel can show what the blueprint requires.
- **`.env.example` had comments on only some keys.** Every key now has a comment, and the file contains placeholders only.

## Client

- **History showed a list, not the required table.** Now a table with API name, versions, date, the four severity counts, verdict and a report link. Pending and failed rows show their status as text.
- **Compare upload progress was combined.** Now names the file being uploaded.
- **Drop zones did not show the file format.** Now shows JSON or YAML with the size.
- **The change table's selecting button was not in the first cell.** It is now the first cell, as the blueprint requires.
- **The detail panel did not show the rule description.** The rule title is shown.
- **The tablet layout did not collapse the sidebar to icons.** Now collapses between 768 and 1023 px.
- **No retry on errors.** History and the report offer a retry button when a request fails. An unknown comparison shows a link back to History.
- **The report header did not show completion time.** Added.
- **No footer repository link.** Added, configured with `VITE_REPOSITORY_URL`; hidden when unset.
- **T-30, T-31 and T-32 had no tests.** Added as page-level tests with a fake API.

## Tests

- Added boundary tests: 1 MB exactly accepted; limit 0, 1, 100 and 101; a spec with no paths; 500-character truncation; paging past the last page.
- Added tests for every correction above.
- The database suite is unchanged and still not executed here.

## Infrastructure and documentation

- **CI had two jobs.** Now one file with one job, as the blueprint requires.
- **README did not follow the 14-section order.** Rewritten in that order. Screenshots and Code0 are stated as pending, not invented.
- **`docs/testing.md` had no test-case matrix.** Now lists T-01 to T-32 and E-01, E-02 with the file and the execution status of each.
- **`docs/code0-log.md` did not contain the five activities.** Now contains them with the evidence each must capture. It is pending.
- **`docs/implementation-status.md` replaced** by `docs/blueprint-compliance.md`, which maps every V1 requirement to its status.

## Not changed, with reasons

- **Vitest instead of Jest.** Kept. Equivalent coverage, runs in the same process, and the blueprint's test levels are all covered. Needs your confirmation.
- **Self-comparison allowed.** Kept, following AC-10. Needs your confirmation.
- **Server-side search.** Kept, as recorded in the design decisions. The V1 text says client-side. Needs your confirmation against V2.
- **JSON text for stored documents.** Kept. MongoDB rejects `$ref` keys as field names.
- **Plain before and after blocks, not highlighted lines.** Kept. The blueprint's cut order allows it.
- **System UI font, not Inter.** Kept, so no font is downloaded.
- **Validation keywords are not compared.** Not changed. The blueprint does not require them; they are now reported as not analysed instead of being silent. This is the largest remaining gap in the engine.
