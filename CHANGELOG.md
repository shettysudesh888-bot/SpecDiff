# Changelog

## 1.5.0 — Phase 3: Docker Compose & Semantic Version Recommendations (2026-12-12)

- **Docker Compose deployment:** Added `docker-compose.yml`, multi-stage `server/Dockerfile` (non-root `node` user), `client/Dockerfile` (`nginx:1.27-alpine`), `client/nginx.conf` (same-origin `/api/` reverse proxy + security headers), and `.dockerignore` files. MongoDB stays internal to the Compose network with persistent volume `specdiff_mongo_data`; client binds localhost-only `127.0.0.1:8080:80`. Added configurable `HOST` (default `127.0.0.1`) and `TRUST_PROXY` (default `0`, set to `1` in Compose).
- **Semantic version recommendations (`server/src/engine/semverAdvice.js`):** Pure, deterministic advisory recommendations (`major`, `minor`, `patch`, `none`, `review`) with pre-`1.0.0`, prerelease, non-SemVer, and insufficient-increment handling. Integrated into `Comparison` persistence/DTO (backward-compatible fallback for historical records), Markdown export, CLI (`text`/`json`/`markdown`), and `ReportPage.jsx`. Engine version remains `1.5.0`.
- **Tests:** Added `server/tests/unit/engine/semverAdvice.test.js` (11 tests, including `docker-compose.yml` validation) and `client/src/__tests__/semverBanner.test.jsx` (1 test).

## 1.5.0 — Phase 2: Standalone CLI & GitHub Actions Contract Gate (2026-12-12)

- **Standalone CLI (`server/bin/specdiff.js`, `server/src/cli/runCli.js`):** Directly reuses Engine `1.5.0` (parsing, validation, external-`$ref` blocking, resource limits, comparison rules, and Markdown rendering) without MongoDB, Express, or external AI APIs. Supports `text`/`json`/`markdown` formats, `--fail-on` policies (`breaking`, `unanalysed`, `risky`, `none`), `--output`, `--max-bytes`, `--help`, `--version`, and exit codes `0`/`1`/`2`. Registered `"bin": { "specdiff": "./bin/specdiff.js" }` in `server/package.json`. Zero new dependencies added.
- **Reusable GitHub Actions contract gate (`.github/workflows/contract-check.yml`, `docs/examples/contract-gate.yml`):** Minimal `contents: read` permissions, safe `env:` variable passing (no unsafe shell interpolation), `pull_request` trigger (never `pull_request_target`), Markdown step-summary publishing, and report artifact upload. Application CI (`.github/workflows/ci.yml`) with `REQUIRE_TEST_DB=1` left intact.
- **CLI tests (`server/tests/unit/cli/specdiffCli.test.js`):** 6 suites verifying all 4 sample scenarios, all formats, all exit codes, all failure policies, unanalysed disclosures, `--output`, determinism, invalid/malformed/oversized/external-`$ref` inputs, subprocess execution without MongoDB, and exact parity with `compareSpecs()`.

## 1.5.0 — Phase 1: Engine Coverage, Path Normalization & Strict CI (2026-12-12)

- **Coverage & false-Identical fixes (`diffEngine.js`, `schemaDiff.js`):**
  - Added detection for `servers` changes (document, path, and operation levels), response headers added/removed/modified, parameter serialization (`style`, `explode`, `allowReserved`, `allowEmptyValue`, `content`), schema `type` appearing/disappearing, request/response `schema` appearing/disappearing, `operationId`, `deprecated`, and a conservative document-level safety net (`tags`, `externalDocs`, `x-*`, and `info` metadata fallback) so `Identical` reflects structural document equality and `Breaking` retains precedence.
- **Path-template normalization (`diffEngine.js`):** Matched equivalent templates such as `/orders/{id}` and `/orders/{orderId}` without false path removal/addition, mapped path parameters safely, flagged ambiguous collisions, and emitted explicit `SD-U005` (`Needs review`) for parameter renames affecting generated SDKs/signatures.
- **Accurate disclosures (`notAnalysed.js`):** Removed implemented directional constraints from the `"not compared"` list and clarified `pattern`/`multipleOf` as requiring manual review.
- **Mandatory DB testing in CI (`database.js`, `.github/workflows/ci.yml`):** Added `REQUIRE_TEST_DB=1` strict mode so unreachable MongoDB fails the test run instead of silently skipping integration tests; enabled `REQUIRE_TEST_DB: "1"` in GitHub Actions with `mongo:8`.

## 1.4.0 — Final Submission Polish (2026-12-12)

- Added non-contractual `title` and `example` to `HANDLED_SCHEMA_KEYWORDS` while retaining `SD-U004` for `readOnly`, `writeOnly`, `deprecated`, `xml`.
- Updated `reportMarkdown.js` empty-change wording to `"No differences were found by the analysed contract rules."`.
- Regenerated `docs/rules.md`, added `format:check`/`contrast`/`mongo:8` to CI, aligned `ComparePage` inputs, linked `/favicon.svg`, archived superseded logs under `docs/archive/`, and recaptured clean viewport screenshots.

## 1.3.0 — Security & Frontend Review Hardening (2026-12-12)

- Added `runToken`/`publishedRunToken` fencing, `"unsupported"` `Change` category enum, cycle-safe non-JSON media-type schema diffs, label-aware comparison identity (`409 COMPARISON_LABEL_CONFLICT`), context-aware `refGuard.js` (`{ resolve: { external: false } }`), and DTO error redaction.
- Fixed mobile-only modal focus trapping, separated validation states, `aria-describedby`, out-of-range pagination recovery, historical rerun labels, and file-selection focus restoration.

## 1.2.0 — Architecture Review Hardening (2026-12-12)

- Resolved local Path Item `$ref`s, added `SD-U005`, atomic retry claiming (`mongoose.trusted`), deduplicated upload label preservation, `/changes` incomplete guard (`409`), pending report auto-polling, and production same-origin routing docs.

## 1.1.0 — Evidence Capture & UI Upgrade

- Added bounded change-evidence capture, directional constraint comparisons, and responsive React 19 UI with locally bundled Inter (`@fontsource-variable/inter` 5.3.1, SIL OFL 1.1) and `playwright-core` 1.66.0 (Apache-2.0, dev dependency).
