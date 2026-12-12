# Local verification report

Date: 2026-12-12. Status labels below refer to checks actually performed.

## Integration and environment

- **Passed:** Inspected the existing uncommitted repository and ZIP entries; rejected unsafe traversal paths before extraction. Staged under the Windows temporary directory and copied the generated files into the repository, preserving `.git`, pre-existing files not in the archive, and any existing private environment file. A simple credential-pattern scan found only test examples and documentation, not apparent credentials; this is not a comprehensive secrets audit.
- **Passed:** Backup of the existing project, including Git metadata and dependencies, is at `C:\Users\shett\Downloads\SpecDiff_backup_20261212_012038`.
- **Passed:** Node v26.13.1 and npm 11.20.0; MongoDB listening on 127.0.0.1:27017. The example environment file is present and the local `.env` was created from it with the requested local URI. No secrets are recorded here.
- **Passed:** Both packages installed with `npm.cmd ci` and their lockfiles. The first attempts encountered Windows permission errors; the old SpecDiff Vite process held a native module open and was stopped. Backend installation completed with `MONGOMS_DISABLE_POSTINSTALL=1` because the optional memory-server binary download stalled; tests used the existing local MongoDB service.
- **Note:** Existing files absent from the archive remain in place. Consequently the frontend test count includes pre-existing tests; review retained files before committing.

## Automated verification

| Check | Status | Result |
| --- | --- | --- |
| Backend lint and format | Passed | Both pass after the correction |
| Backend unit suite | Passed | 149 tests, 12 files |
| Backend full suite with database | Passed | 161 tests, 13 files, including 12 database tests; rerun after correction |
| Frontend lint and format | Passed | Both pass |
| Frontend tests | Passed | 37 tests, 6 files, including retained pre-existing tests; Claude's 30 is not the count in the integrated tree |
| Frontend production build | Passed | Vite build completed |
| Dependency audits | Passed | Backend and frontend each report 0 vulnerabilities at verification time |

Database test cleanup was inspected: it deletes all documents in every collection in the selected database and requires its name to contain `test`. The suite ran against `specdiff_test_codex_20261212_0127`, a dedicated disposable name, rather than the development database. No unrelated database was intentionally cleared. The full suite exercises duplicate handling, persistence, failed comparison recovery, uploads, invalid inputs, references, recursive comparison, verdicts, errors and export. Its initial run passed but did not reproduce the production filter setting; the corrected test setup now enables it.

## Live verification

- **Passed:** Backend health and frontend proxy health returned connected; four built-in samples were available.
- **Passed:** Uploaded YAML samples and compared via the frontend proxy. Identical: 0 changes; Breaking: 14 breaking and 1 risky; Compatible with risks: 11 risky; Compatible: 8 safe. Four entries appeared in history and Markdown export returned HTTP 200.
- **Passed after fix:** Breaking severity filter returned 14 changes, `/orders` prefix returned 15, and `enum` search returned 3.
- **Passed:** An isolated backend on port 15001 with an unreachable local MongoDB URI remained available after retries and returned HTTP 503 with degraded/disconnected health. The isolated process was stopped afterward.
- **Unverified:** Live disconnect and reconnection after a previously established database connection; no system MongoDB service was stopped. JSON upload and other error paths were covered by automated tests but were not separately exercised in the live workflow. Full independent inspection of every frontend state and API contract remains incomplete.

## Browser verification

**Unverified:** The browser automation host was unavailable. To check manually, open http://localhost:5173, confirm API connected, choose the breaking sample and compare, select a change, filter by severity and path, search for `enum`, download the Markdown report, open History and reopen the report. Repeat with identical, risky and safe samples. Check file upload, invalid-file errors, loading and empty states, navigation, and a 375-pixel viewport. The local development servers were started for this review.

## Bugs and modified files

- `server/src/services/comparisonService.js`: marked the server-constructed, validated severity and path operators as trusted for Mongoose sanitization. Previously both filters returned 400 in the running application.
- `server/tests/helpers/database.js`: enabled the same Mongoose filter sanitization used in production, so integration tests exercise the actual setting.
- `server/tests/integration/api.test.js`: added path-prefix coverage alongside the existing severity filter test.
- `docs/LOCAL_VERIFICATION_REPORT.md`: this report. The generated project files were integrated from the archive; original versions are in the backup. `server/.env` was created locally and remains private.

## Remaining issues and readiness

**Needs review:** Browser behavior and visual accessibility, live reconnect after a disconnect, and comprehensive independent contract and UI review remain unverified. The application documents limitations in validation-keyword and composed-schema analysis. The actual Blueprint V2 was not available, so V2 compliance is not verified. Code0 activities and assessment submission remain pending and were not performed. No commit or push was made. Recommended next steps are to complete the manual browser checks, test reconnection in an isolated environment, review retained pre-existing files, and compare against the actual Blueprint V2. The application is locally runnable and its automated suites pass, but final assessment readiness is not yet established.
