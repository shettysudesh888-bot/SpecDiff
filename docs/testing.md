# Testing and verification

## V3 baseline attempt — 2026-12-12

Follow-up implementation check: the complete server suite passed **223 tests** against a generated guarded database; server lint and format passed. The client suite passed **40 tests**, and its production build, lint and format checks passed after the report-layout adjustments. Both npm audits returned zero vulnerabilities. The contrast script passed all 18 listed token pairs. Browser automation passed the checks recorded in `docs/browser-verification.md`, and screenshots are in `docs/screenshots/`. The browser database `specdiff_test_20261211212703972_0ff71e48` was dropped after verification. These results do not establish that every V3 acceptance item has been implemented or verified.

Follow-up: the local MongoDB service was already running. With `TEST_MONGODB_URI` pointing to the local server, the guarded suite passed all 162 server tests, including the 12 previously skipped integration tests. A separate probe created and dropped `specdiff_test_20261211203340610_36d580d7`; a subsequent database listing confirmed its absence. The client baseline was 37 passing tests. `npm.cmd ls --all` returned success in both packages, and a separate server `npm.cmd audit` reported zero vulnerabilities. No application database was intentionally accessed or modified. The native-module lock owner was not conclusively identified; an existing Vite process was left running.

- Server: `npm.cmd ci` completed and reported zero vulnerabilities; lint and format check passed. `npm.cmd test` reported 150 passed and 12 skipped (162 total), including the new database guard test. The original non-database test count was therefore 149; the database tests did not execute.
- Client: `npm.cmd ci` failed with an EPERM error on a locked native module. Dependencies were restored with `npm.cmd install --ignore-scripts --no-audit --no-fund`; lint, format check, all 37 tests, and the production build passed afterwards. `npm.cmd audit` reported zero vulnerabilities.
- The sandboxed audit requests failed because the npm registry could not be resolved; the client audit succeeded with registry access. The server install's audit reported zero vulnerabilities, but a separate successful `npm.cmd audit` has not yet been recorded.
- Database tests now generate a `specdiff_test_` name and guard it against the application database name from `MONGODB_URI`. The guard's rejection case passed. The MongoDB suite was skipped, so connection, teardown and database preservation have not been independently verified against a running database. No command intentionally connected to the application database.
- Browser verification, screenshots, V3 implementation, and its full acceptance checks have not been completed.

This file records what was run, what passed, and what has not been run. Nothing is marked passed unless a command produced that result.

## Commands

```powershell
cd server
npm.cmd run lint
npm.cmd run format:check
npm.cmd run test:unit                      # no database needed
$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017/specdiff_test"
npm.cmd test                               # everything, including the database suite

cd ..\client
npm.cmd run lint
npm.cmd run format:check
npm.cmd test
npm.cmd run build
```

## Results from the build environment

| Check | Result |
| --- | --- |
| Server lint (`eslint .`) | Passed, 0 problems |
| Server format (`prettier --check .`) | Passed |
| Server tests, non-database (unit, regression, HTTP, corrections, boundaries) | 149 passed, 0 failed |
| Server tests, database suite (`integration/api.test.js`) | 12 skipped. Not executed: the sandbox could not download MongoDB. |
| Server dependency audit | Passed, 0 vulnerabilities |
| Client lint | Passed, 0 problems |
| Client format | Passed |
| Client tests (component and page) | 30 passed, 0 failed (4 files) |
| Client production build | Passed (2284 modules) |
| Client dependency audit | Passed, 0 vulnerabilities |
| Live API run without MongoDB | Passed: the process stayed up; `/api/health` returned 503 degraded; a valid upload returned 503 DATABASE_UNAVAILABLE; an unknown query key returned 400; `/api/samples` returned 200. Checked through the Vite proxy as well. |

## Test-case matrix (blueprint section 9)

Status key: **Executed** means it ran and passed in the build environment. **Not executed** means the file exists but needs MongoDB or a browser, so it was not run here.

| ID | Level | Scope | File | Status |
| --- | --- | --- | --- | --- |
| T-01 | Unit | Compare a spec with itself: zero changes | unit/engine/diffEngine.test.js | Executed |
| T-02 | Unit | Operation removed: SD-B001 | unit/engine/diffEngine.test.js | Executed |
| T-03 | Unit | Required query parameter added: SD-B003 | unit/engine/diffEngine.test.js | Executed |
| T-04 | Unit | Optional parameter added: SD-S002 | unit/engine/diffEngine.test.js | Executed |
| T-05 | Unit | Optional parameter made required: SD-B004 | unit/engine/diffEngine.test.js | Executed |
| T-06 | Unit | Response property removed: SD-B010 | unit/engine/diffEngine.test.js | Executed |
| T-07 | Unit | Response property added: SD-S003 | unit/engine/diffEngine.test.js | Executed |
| T-08 | Unit | Enum value removed from a request schema: SD-B009 | unit/engine/diffEngine.test.js | Executed |
| T-09 | Unit | Enum value added to a response schema: SD-R002 | unit/engine/diffEngine.test.js | Executed |
| T-10 | Unit | Property type changed: SD-B008 | unit/engine/diffEngine.test.js | Executed |
| T-11 | Unit | Self-referencing schema: completes, SD-U002 at the cycle point | unit/engine/diffEngine.test.js | Executed |
| T-12 | Unit | oneOf on one side only: SD-U001, never safe | unit/engine/diffEngine.test.js | Executed |
| T-13 | Unit | Every rule ID is referenced by a test | unit/engine/rules.test.js | Executed |
| T-14 | Unit and integration | Malformed YAML and JSON: parser error with a position; HTTP 400 | unit/engine/parseSpec.test.js; integration/http.test.js | Executed |
| T-15 | Unit and integration | External references rejected with EXTERNAL_REF | unit/engine/refGuard.test.js; integration/http.test.js | Executed |
| T-16 | Unit | Alias count above 100 rejected | unit/engine/parseSpec.test.js | Executed |
| T-17 | Integration | 1 MB plus one byte: 413. Exactly 1 MB is not rejected for size. | integration/http.test.js; integration/corrections.test.js | Executed |
| T-18 | Unit and integration | OpenAPI 3.1 rejected, message names 3.1.0 | unit/engine/validateSpec.test.js; integration/http.test.js | Executed |
| T-19 | Integration | Same file uploaded twice: 201, then 200 with the same ID | integration/api.test.js | Not executed (needs MongoDB) |
| T-20 | Integration | Different API names: 422 API_NAME_MISMATCH | integration/api.test.js | Not executed (needs MongoDB) |
| T-21 | Integration | Same pair compared twice: second call 200, same ID | integration/api.test.js | Not executed (needs MongoDB) |
| T-22 | Integration | `severity=breaking&limit=10&page=2`: correct items and metadata | integration/api.test.js | Not executed (needs MongoDB) |
| T-23 | Integration | limit=0, limit=101 and an unknown query key: 400 | integration/corrections.test.js (validation runs before the database); integration/api.test.js | Executed (validation); database part not executed |
| T-24 | Integration | report.md lists every breaking change, pipes escaped | integration/api.test.js; unit/engine/reportMarkdown.test.js | Markdown escaping executed; API part not executed |
| T-25 | Integration | report.md for a pending comparison: 409 | integration/api.test.js | Not executed (needs MongoDB) |
| T-26 | Integration | Change insert fails half way: status failed, no changes remain | integration/api.test.js | Not executed (needs MongoDB) |
| T-27 | Integration | Database disconnected: health 503, upload DATABASE_UNAVAILABLE | integration/http.test.js; integration/corrections.test.js | Executed |
| T-28 | Integration | 61st request in the window: 429 | integration/http.test.js | Executed |
| T-29 | Regression | Engine output for the sample pair matches the golden file byte for byte | regression/golden.test.js | Executed |
| T-30 | Component | Breaking chip: only breaking rows; chip pressed | client __tests__/reportPage.test.jsx | Executed |
| T-31 | Component | Empty change list on identical specs: equivalence message | client __tests__/reportPage.test.jsx | Executed |
| T-32 | Component | Long values: scrollable before and after blocks | client __tests__/reportPage.test.jsx | Executed |
| E-01 | Manual | Full path from upload to Markdown download; AC-01 to AC-10 | none (manual) | Requires local verification |
| E-02 | Manual | 375 px width: drawer, two-column cards, scrolling table | none (manual) | Requires local verification |

## Boundary conditions

| Condition | Test | Status |
| --- | --- | --- |
| File of exactly 1,048,576 bytes accepted | integration/corrections.test.js | Executed |
| limit 1 and 100 accepted; 0 and 101 rejected | unit/boundaries.test.js; corrections.test.js | Executed |
| Page beyond the last page: empty list with the correct total | unit/boundaries.test.js (window and totals). The database query itself: integration/api.test.js | Window executed; database part not executed |
| Spec with no paths compares to zero changes | unit/boundaries.test.js | Executed |
| Path of exactly 500 characters kept; longer truncated | unit/boundaries.test.js | Executed |

## Tests that cannot run in the build environment

- **The database suite** (`integration/api.test.js`, 12 tests). MongoDB could not be downloaded from the sandbox (`fastdl.mongodb.org` is not an allowed host), so these tests were skipped with a reason. They are implemented and lint clean, but their results are unknown until you run them with `TEST_MONGODB_URI`.
- **Browser behaviour.** The React pages are tested in jsdom, not in a real browser. Drag and drop, responsive layout at 375 px and 1024 px, and keyboard focus need the manual checks E-01 and E-02.
- **Screenshots.** None have been captured. The blueprint asks for them from the running application.
