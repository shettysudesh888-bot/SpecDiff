# Blueprint compliance report

## Which blueprint this report checks

**Blueprint V2 was not available to this review.** The attached file in the upload folder is the V1 document (`SpecDiff_development_blueprint.pdf`, dated Dec 11, 2026). It has no Section 14. The "14." heading in that file is the licence section. The two text attachments in the same folder are the project-selection and prompt files, not a V2 blueprint.

This report therefore checks the code against **V1 in full**, and against the decisions recorded during the build that V2 Section 14 is said to contain: the verdict table, SD-S008 and SD-R007 wording, SD-S009, reset-and-rerun for failed comparisons, server-side search, built-in samples, and identical-spec handling. Please re-attach V2, or confirm that V1 is the correct reference, so the remaining differences can be checked.

## Status key

- **Met:** implemented and covered by a test that was executed and passed.
- **Met, not executed:** implemented; the test needs MongoDB or a browser and was not run here.
- **Partly met:** implemented with a stated difference.
- **Deviation:** a documented, deliberate difference from the blueprint text. Each one needs your confirmation.
- **Not met:** not implemented. Listed so that nothing is hidden.

## 1. Scope and acceptance criteria

| Requirement | Status | Evidence |
| --- | --- | --- |
| Upload two OpenAPI 3.0.x files in JSON or YAML, up to 1 MB each | Met | `specService.js`, `middleware/upload.js`, `Dropzone.jsx` |
| Reject other versions with a clear message | Met | `validateSpec.js`; test T-18 |
| Diff paths, operations, parameters, bodies, responses, nested schemas | Met | `diffEngine.js`, `schemaDiff.js` |
| Classify each change as breaking, risky or safe, with rule ID and suggestion | Met | `classify.js`, `rules.js`; AC-06 test |
| Store specs, comparisons and changes in MongoDB | Met, not executed | `models/`, `comparisonService.js`; database suite |
| Report with severity filters, text search and before-and-after panel | Met | `ReportPage.jsx`; T-30, T-32 |
| List past comparisons | Met, not executed | `HistoryPage.jsx`; database suite for the list |
| Export as Markdown | Met | `reportMarkdown.js`; `GET /comparisons/:id/report.md` |
| Out of scope: no login, no AI, no external references | Met | No auth, no AI, `refGuard.js` |
| AC-01 valid pair produces a report | Met, not executed | Database suite (needs MongoDB) |
| AC-02 malformed file returns 400 | Met | HTTP test T-14 |
| AC-03 file over 1 MB returns 413 | Met | HTTP test T-17 |
| AC-04 non-3.0 document returns 422 naming its version | Met | HTTP test T-18 |
| AC-05 external `$ref` returns 422 naming it | Met | HTTP test T-15 |
| AC-06 every change has rule ID, severity, path and suggestion | Met | `diffEngine.test.js` |
| AC-07 summary counts equal stored changes per severity | Met (engine); Met, not executed (stored) | `diffEngine.test.js`; database suite |
| AC-08 reloading a report URL shows the same report | Met, not executed | Route `/comparisons/:id`; database suite |
| AC-09 Markdown export lists every breaking change | Met (renderer); Met, not executed (API) | `reportMarkdown.test.js`; database suite |
| AC-10 identical specs produce zero changes | Met | `diffEngine.test.js`; database suite |

## 2. Application workflow and error handling

| Requirement | Status | Evidence |
| --- | --- | --- |
| Compare button disabled until both files pass client checks and API names match | Met | `canCompare` in `lib/validation.js`; `ComparePage.jsx` |
| Client checks extension and size before upload | Met | `validateFile` |
| Upload progress shown per file | Met | `ComparePage.jsx` names the file being uploaded |
| Malformed JSON or YAML: 400 with line and column | Met | `parseSpec.js`; test T-14 |
| Structural validation errors: 422 with first five messages | Met | `validateSpec.js` (`MAX_MESSAGES = 5`) |
| Different API names: 422 with an explanation | Met | `comparisonService.js` |
| Database unavailable: 503 from health, retry banner in the UI | Met | Retry banners in `HistoryPage.jsx` and `ReportPage.jsx`; test T-27 |
| Failed comparison shown as failed in History | Met | `HistoryPage.jsx` shows the status |
| Unknown comparison: 404 with a plain message | Met | `ReportPage.jsx` ("does not exist", link to History) |
| History: API name, versions, date, four severity counts, link to report | Met, not executed | `HistoryPage.jsx` table; T-30 covers the report only |
| History pagination with `page` and `limit` | Met | `listComparisons`; 25 per page |
| Server-side filtering with query parameters | Met | `listChanges` |

## 3. Architecture and libraries

| Requirement | Status | Evidence |
| --- | --- | --- |
| Two packages, `client` and `server`, in one repository | Met | Repository layout |
| Engine has no dependency on Express, Mongoose or React | Met | `server/src/engine` imports only the engine, `yaml`, `swagger-parser` and the `AppError` class |
| Libraries: express, mongoose, multer, swagger-parser, yaml, zod, helmet, cors, express-rate-limit | Met | `server/package.json` |
| Test framework: Jest | **Deviation.** Vitest with Supertest is used. Same coverage, and it runs in the same Node process. Confirm. | `vitest.config.js` |

## 4. Database design

| Requirement | Status | Evidence |
| --- | --- | --- |
| Three collections: specs, comparisons, changes | Met | `models/` |
| specs: apiName pattern and length, versionLabel, SHA-256 contentHash, format, openapiVersion | Met | `models/Spec.js` |
| specs: `document` stored as an object, under 1 MB | **Deviation.** Stored as JSON text in `documentJson`, because MongoDB rejects `$ref` keys. The API still returns the object with `include=document`. | `models/Spec.js`; `specService.js` |
| comparisons: fields, status enum, summary, durationMs | Met | `models/Comparison.js` |
| changes: severity, ruleId pattern, category enum, method, path, location, values, message, suggestion | Met | `models/Change.js` |
| Indexes: specs unique on apiName and contentHash; comparisons unique on the pair and engine version | Met | `models/` |
| Indexes for history and change lists | Met | `models/Comparison.js`, `models/Change.js` |
| Duplicate upload returns the existing spec with 200 | Met, not executed | `specService.js`; T-19 |
| Same pair returns the existing comparison; new engine version creates a new one | Met, not executed | `comparisonService.js`; T-21 |
| Write order: pending, batches of 500, completed; failure deletes changes and marks failed | Met (code); test T-26 not executed | `comparisonService.js` |
| Changes sorted by severity then `_id` | Met | `listChanges` |
| Free-text search over message and path runs on the client | **Deviation.** Runs on the server, as recorded in the design decisions. Searches over both fields, case-insensitively. | `listChanges` |
| Mongoose validators, zod before any database call | Met | `models/`, `validation/schemas.js` |

## 5. REST API

| Requirement | Status | Evidence |
| --- | --- | --- |
| All endpoints in section 6 exist under `/api` | Met | `routes/` |
| Unknown query parameters rejected with 400 | Met (corrected in this review) | `strictObject` on every query schema |
| `limit` 1 to 100, default 25; `page` at least 1 | Met | `validation/schemas.js`; boundary tests |
| `GET /api/specs` requires `apiName` | Met (corrected in this review) | `specListQuery` |
| Response shapes: list `{items,page,limit,total}`, summary with id, apiName, status, summary | Met (plus `totalPages`) | `docs/api.md` |
| Error shape `{error:{code,message,details}}` | Met | `errorHandler.js` |
| Rate limit only on upload and comparison routes: 60 per 15 minutes | Met | `rateLimit.js`; T-28 |
| Codes used in the MVP | Met, with additional codes `COMPARISON_IN_PROGRESS`, `COMPARISON_FAILED` and `RATE_LIMITED` | `docs/api.md` |

## 6. Frontend and UI design

| Requirement | Status | Evidence |
| --- | --- | --- |
| Colour tokens (bg, surface, border, text, muted, primary, severity colours) | Met | `client/src/index.css` |
| Contrast checked against WCAG AA 4.5:1 | **Not verified.** The colours are the blueprint's values; no contrast tool was run. | Needs local check |
| Inter typeface | **Deviation.** The system UI font is used, so no font is downloaded. | `index.css` |
| Severity shown with an icon and a word | Met | `SeverityBadge.jsx` |
| Sidebar with Compare and History; GitHub link in the footer | Partly met. The link appears when `VITE_REPOSITORY_URL` is set at build time, and is hidden otherwise. | `Sidebar.jsx` |
| Phone (below 768 px): drawer; summary cards in two columns | Met | `AppShell.jsx`, `SummaryCards.jsx` |
| Tablet (768 to 1023 px): sidebar collapsed to icons | Met (corrected in this review) | `Sidebar.jsx` |
| Drop zones are buttons that open the file picker; keyboard usable | Met | `Dropzone.jsx` |
| Severity chips are buttons with `aria-pressed` | Met | `SummaryCards.jsx`, `FilterBar.jsx`; T-30 |
| Change table uses semantic markup; first cell of each row is the selecting button | Met (corrected in this review) | `ChangeTable.jsx`; component test |
| Report header: API name, version labels, completion time, export button | Met (completion time added in this review) | `ReportPage.jsx` |
| Detail panel: rule ID and description, message, suggestion, old and new definitions | Met. The rule title is shown as the description. | `DetailPanel.jsx`; T-32 |
| Changed lines highlighted in the detail panel | **Not met.** Plain before and after blocks are shown. The blueprint's cut order allows this. | `DetailPanel.jsx` |
| History table with counts per severity | Met (corrected in this review) | `HistoryPage.jsx` |
| Loading, empty, success and error states on each screen | Met | `States.jsx`, pages |
| Footer and focus rings never removed | Met | `index.css` (`:focus-visible`) |
| Visual layout checked in a browser | **Not executed.** Requires local verification (E-02). | Needs local check |

## 7. Security and reliability

| Risk | Safeguard in code | Test | Status |
| --- | --- | --- | --- |
| Oversized upload | multer limit 1,048,576 bytes | T-17 | Met |
| Malformed JSON or YAML | Safe parsers; errors mapped to 400 with position | T-14 | Met |
| YAML alias expansion | `maxAliasCount` 100 | T-16 | Met |
| External references and SSRF | `refGuard` rejects any `$ref` not starting with `#/` | T-15 | Met |
| Deep or circular structures | Visited pairs; depth limit 50; SD-U002 | T-11 | Met |
| Path abuse via filenames | Filenames are never stored or written to disk | Design | Met |
| NoSQL injection | zod validation; `sanitizeFilter`; no raw request objects reach a query | Validation tests | Met |
| Stored XSS | React escapes text; no `dangerouslySetInnerHTML`; Markdown export escapes cells | `reportMarkdown.test.js` | Met |
| Flooding | Rate limiter, 60 per 15 minutes on upload and comparison | T-28 | Met |
| Browser attacks | helmet headers; CORS limited to `CLIENT_ORIGIN` | HTTP tests | Met |
| Error details leaking | Generic 500 message; stack traces logged only in development | `errorHandler.js` | Met (corrected in this review) |
| Secrets in the repository | `.env` ignored; `.env.example` holds placeholders only | `.gitignore` | Met; git history check pending |
| Database failure | Five retries; 503 from health; no process exit; background retry | T-27; corrections test | Met (corrected in this review) |

Known limits, stated in the README: no authentication, and no encryption at rest beyond what MongoDB provides.

## 8. Testing and validation

| Requirement | Status |
| --- | --- |
| Test matrix T-01 to T-32 and E-01, E-02 | Mostly met. See `docs/testing.md` for each ID. T-19 to T-22 and T-24 to T-26 need MongoDB and were not executed. E-01 and E-02 are manual. |
| Golden regression test, byte for byte | Met (T-29) |
| Rule coverage: every rule referenced by a test (T-13) | Met, including SD-U003 |
| Component tests for chips, table, filter bar, detail panel | Met (T-30 to T-32) |
| Boundary conditions | Met (`unit/boundaries.test.js`, `corrections.test.js`). The database paging query is not executed. |
| Fixtures for breaking, safe, risky, recursive, malformed, 3.1, external, alias | Met (`server/tests/fixtures/specs/`) |

## 9. Environment and GitHub submission

| Requirement | Status |
| --- | --- |
| `.gitignore`: node_modules, .env, dist, coverage, .DS_Store, Thumbs.db, *.log | Met |
| `.gitattributes`: `* text=auto eol=lf` | Met |
| `.env.example` with a comment for each key | Met (corrected in this review) |
| `.github/workflows/ci.yml`: one file, one job, Node 22, npm caching, lint, server tests, client tests and build | Met (corrected in this review). Not yet run on GitHub. |
| README with the 14 sections in the blueprint's order | Met (corrected in this review) |
| `docs/architecture.md`, `docs/api.md`, `docs/rules.md`, `docs/testing.md`, `docs/code0-log.md` | Met |
| Screenshots: Compare, Report, detail panel, History, export | **Not met.** None captured. They must come from the running application. |
| Code0 log with five real entries | **Not met.** Pending, by design. Nothing has been performed. |
| Public repository with no secrets in its history | **Not verified.** Requires your check. |
| Setup steps tested from a clean clone | **Not executed.** Requires your check. |
| Submission link and email | Not applicable here. Requires your action. |

## 10. Code0 integration

Five activities from the blueprint are defined in `docs/code0-log.md` with the evidence each one must capture. No Code0 activity has been performed, and none is claimed.
