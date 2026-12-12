# SpecDiff

SpecDiff is a deterministic **OpenAPI 3.0 contract comparison and breaking-change detection** web application built on the **MERN stack** (MongoDB, Express 5, React 19, Node.js). It was developed for the Frigga Cloud Software Developer Intern practical assessment.

Every comparison uses a fixed, rule-based engine (**Engine `1.5.0`**) with no AI services, no machine learning, no external network calls, and no paid APIs.

> **Scope note:** A verdict covers only the rules and constructs SpecDiff analyses (reported with every comparison as `engineVersion` and `scope`). Unanalysed constructs, runtime behaviour, client code, and undocumented behaviour are outside this verdict. A `Compatible` verdict is not a guarantee that existing clients will work.

---

## Problem Statement

When teams evolve REST APIs, seemingly small contract changes (tightened request constraints, removed enum values, changed response types, or altered non-JSON schemas) can silently break downstream clients. Manual diffing of large YAML or JSON specifications is slow and error-prone. SpecDiff automates deterministic contract comparison, classifies each finding by compatibility impact, presents structured before-and-after evidence with migration guidance, persists historical reports in MongoDB, and exports Markdown reports.

---

## Features

- **Spec upload & validation:** Drag-and-drop or file-picker upload for OpenAPI `3.0.x` JSON and YAML files (up to `1 MB` each) with independent client-side validation states, accessible `aria-invalid`/`aria-describedby` feedback, and predictable keyboard focus restoration.
- **Strict safety & reference guards:** Rejects OpenAPI `2.x` and `3.1`, malformed JSON/YAML (with line/column), empty files, oversized uploads (`413`), and external `$ref` targets (`422 EXTERNAL_REF`). Uses context-aware OpenAPI 3.0 parsed reference traversal (avoiding false positives on literal prose/example data while validating colliding property/component names) with external parser resolution disabled (`{ resolve: { external: false } }`).
- **Deterministic Engine `1.5.0`:**
  - Resolves local Path Item, parameter, request body, response, and schema `$ref` pointers.
  - Normalizes equivalent path templates (such as `/orders/{id}` and `/orders/{orderId}`) safely without false removal/addition findings, while flagging parameter renames (`SD-U005`) and ambiguous collisions.
  - Compares paths, operations (`operationId`, `deprecated`), `servers` (document, path, operation), parameters (including `style`, `explode`, `allowReserved`, `allowEmptyValue`, `content`), request bodies, responses (including response headers added/removed/modified), media types, nested/recursive schemas (cycle detection + depth guard of `50` + comparison budget of `100,000`), schema/type presence, and directional constraint rules.
  - Detects changes in unsupported constructs (`webhooks`, `security`, `components.{callbacks,links,securitySchemes}`, operation `{callbacks,security}`, `tags`, `externalDocs`, top-level `x-*`) and non-JSON media-type schemas, emitting explicit `SD-U005` (`Needs review`) findings rather than misleading `Identical`/`Compatible` verdicts. An `Identical` verdict means **no differences were found by the analysed contract rules** (not a guarantee of literal document identity).
  - Classifies findings into `breaking`, `risky`, `unanalysed`, and `safe` with rule IDs, JSON Pointer locations, structured before/after evidence, and migration recommendations.
- **Verdicts:** `Breaking`, `Needs review`, `Compatible with risks`, `Compatible`, or `Identical`.
- **Interactive report & evidence inspector:** Summary cards, severity distribution bar, server-side search/severity/method/path filters, out-of-range pagination recovery, syntax-highlighted JSON evidence, line diff, copy controls, Markdown report export, and responsive evidence inspector (non-modal side panel on desktop `>= 1024px`, modal dialog with focus trapping on mobile `< 1024px`).
- **History & engine compatibility:** Stores comparisons in MongoDB with label-aware comparison identity (`oldSpecId`, `newSpecId`, `engineVersion`, `oldVersionLabel`, `newVersionLabel`), run-token fencing against stale/concurrent workers, automatic polling for pending reports, legacy `1.0.0`/`1.1.0`/`1.2.0` record preservation, and one-click reruns preserving original version labels.
- **Resilient degraded mode:** Starts cleanly when MongoDB is unavailable (`503` on `/api/health` and data routes) and retries automatically every `15s`.

---

## Technology Stack

- **Frontend:** React 19, Vite 8, React Router 7, TanStack Query 5, Tailwind CSS v4, lucide-react, locally bundled Inter variable font.
- **Backend:** Node.js (22.13+ / 24+), Express 5, Mongoose 9, MongoDB, Zod 4, Multer 2, swagger-parser, yaml, Helmet, CORS, express-rate-limit.
- **Testing & Quality:** Vitest, Supertest, mongodb-memory-server, React Testing Library, jsdom, playwright-core, ESLint 10, Prettier 3.

---

## Architecture

```mermaid
flowchart LR
  UI["React 19 Client (Vite / dist)"] -->|"Relative /api requests"| API["Express 5 Routes"]
  API --> MW["Middleware: helmet, CORS, rate limit, multer, zod"]
  MW --> CTRL["Controllers"]
  CTRL --> SVC["Services (run-token fencing, dedup, redaction)"]
  SVC --> ENG["Engine 1.5.0 (pure deterministic functions)"]
  CLI["Standalone CLI (server/bin/specdiff.js)"] --> ENG
  GHA["GitHub Actions Contract Gate"] --> CLI
  SVC --> MODELS["Mongoose 9 Models (Spec, Comparison, Change)"]
  MODELS --> DB[(MongoDB)]
```

The comparison engine (`server/src/engine/`) has no dependency on Express, Mongoose, or React. Full details are in [docs/architecture.md](docs/architecture.md) and [docs/api.md](docs/api.md).

---

## Screenshots

| Compare page (`1440px`) | Breaking report |
| :---: | :---: |
| ![Compare page](docs/screenshots/01-compare-1440.png) | ![Breaking report](docs/screenshots/02-breaking-report.png) |

| Evidence inspector | Filtered changes |
| :---: | :---: |
| ![Evidence inspector](docs/screenshots/03-breaking-evidence.png) | ![Filtered changes](docs/screenshots/06-filters.png) |

| Comparison history | Mobile compare (`375px`) |
| :---: | :---: |
| ![History page](docs/screenshots/05-history.png) | ![Mobile compare](docs/screenshots/04-compare-375.png) |

Additional scenario and responsive captures (`02-risky-report.png`, `02-safe-report.png`, `02-identical-report.png`, `04-compare-900.png`, `04-compare-768.png`) are available in [docs/screenshots/](docs/screenshots/).

---

## Getting Started

### Prerequisites

- **Node.js:** Server `22.13+` or `24+`; Client `22.22.2+`, `24.15+`, or `26+`.
- **MongoDB:** Community `8.x` running locally on `127.0.0.1:27017` (or a MongoDB Atlas free-tier URI).
- **Platform note:** Full local execution and browser verification were tested on **Windows 11** (PowerShell, using `npm.cmd` / `npx.cmd`). Linux and macOS commands below are standard equivalents (CI runs on Ubuntu with MongoDB 8).

### Installation & Running

**Windows (PowerShell — tested):**

```powershell
git clone <your-repository-url> specdiff
cd specdiff

cd server
copy .env.example .env          # review MONGODB_URI and CLIENT_ORIGIN
npm.cmd ci
npm.cmd run dev                 # Terminal 1 — API on http://127.0.0.1:5000

cd ..\client
npm.cmd ci
npm.cmd run dev                 # Terminal 2 — UI on http://localhost:5173
```

**Linux / macOS (bash/zsh — documented):**

```bash
git clone <your-repository-url> specdiff
cd specdiff

cd server && cp .env.example .env && npm ci && npm run dev   # Terminal 1
cd ../client && npm ci && npm run dev                        # Terminal 2
```

`.env` is git-ignored and must never be committed. Every variable is documented in [server/.env.example](server/.env.example). Open `http://localhost:5173` (Vite proxies `/api` to `http://127.0.0.1:5000`).

### Production Same-Origin API Routing

The production client build (`npm.cmd run build` in `client/`) emits static assets to `client/dist/` that call relative `/api/...` paths. In production, serve `client/dist/` and reverse-proxy `/api` to `http://127.0.0.1:5000` on the **same origin** (with SPA fallback to `index.html` for client routes), and set `CLIENT_ORIGIN` in `server/.env` to the exact public origin. See [docs/architecture.md](docs/architecture.md#production-same-origin-api-routing) for an nginx configuration example.

---

### Docker Compose Deployment (One-Command Local Stack)

SpecDiff includes a multi-stage [docker-compose.yml](docker-compose.yml) deployment with internal-only MongoDB, Express API, and Nginx-served React frontend:

```mermaid
flowchart LR
  Browser["Host Browser (http://127.0.0.1:8080)"] --> Nginx["client (nginx:1.27-alpine)"]
  Nginx -->|"/api/ reverse proxy"| Server["server (node:22-alpine, HOST=0.0.0.0, TRUST_PROXY=1)"]
  Server -->|"Internal network only"| Mongo["mongo (mongo:8, volume: specdiff_mongo_data)"]
```

```bash
# Build and start
docker compose up --build -d

# View logs / status
docker compose ps
docker compose logs -f server

# Stop containers (preserves MongoDB data volume)
docker compose down

# Stop and remove database volume (destructive — deletes stored comparisons!)
docker compose down -v
```

- **Security defaults:** Only `127.0.0.1:8080` is published to the host (because SpecDiff has no authentication). MongoDB has **no** published host port. `TRUST_PROXY=1` trusts exactly the single internal Nginx hop.
- **Verification note:** `docker-compose.yml` is parsed and validated by automated tests (`semverAdvice.test.js`). Docker was **not installed** on the local verification machine, so live container execution was not run here.

### Semantic Version Recommendations (Advisory)

Every completed comparison (Web UI, API DTO, Markdown export, and CLI `text`/`json`/`markdown` outputs) includes an advisory `semverRecommendation`:

| Comparison finding | Pre-`1.0.0` (`0.y.z`) | Stable (`>= 1.0.0`) |
| --- | --- | --- |
| Breaking (`breaking > 0`) | `minor` (SemVer permits breaking changes in `0.x.y`) | `major` |
| Risky or unanalysed (`risky > 0` or `unanalysed > 0`) | `review` (manual review required) | `review` |
| Safe feature additions | `minor` | `minor` |
| Documentation-only (`SD-S007` only) | `patch` | `patch` |
| Zero differences | `none` | `none` |

- When both version labels are valid non-prerelease SemVer (optional leading `v`), SpecDiff checks whether the actual increment is `sufficient` or `insufficient` (e.g., `1.0.0 → 1.0.1` with breaking changes warns `may be insufficient`).
- Prerelease labels (e.g., `1.0.0-alpha.1`) return `prerelease_review` instead of false warnings.
- Non-SemVer labels (e.g., `v1`, `release-jan`) still receive bump guidance without forcing SemVer or producing false mismatch warnings.
- This recommendation is **advisory only** and does not guarantee runtime compatibility.

## Standalone CLI & GitHub Actions Contract Gate

Automated API contract validation catches breaking and unanalysed changes in pull requests before they reach production or break downstream clients. SpecDiff provides a standalone CLI that directly reuses **Engine `1.5.0`** (parsing, validation, external-`$ref` blocking, resource limits, comparison rules, and Markdown rendering) **without MongoDB, Express, or external AI APIs**.

### CLI Usage

From `server/` (works on Windows, Linux, and macOS):

```powershell
# Windows (PowerShell — tested)
cd C:\SpecDiff\server
node bin/specdiff.js samples/orders-v1.yaml samples/orders-v2-breaking.yaml --format text --fail-on breaking
node bin/specdiff.js samples/orders-v1.yaml samples/orders-v2-risky.yaml --format json --fail-on risky --output report.json
node bin/specdiff.js samples/orders-v1.yaml samples/orders-v2-safe.yaml --format markdown --output report.md
node bin/specdiff.js --help
node bin/specdiff.js --version
```

```bash
# Linux / macOS (bash/zsh — documented equivalent)
cd server
node bin/specdiff.js samples/orders-v1.yaml samples/orders-v2-breaking.yaml --format text --fail-on breaking
```

### Options & Output Formats

- `--format, -f`: `text` (default), `json`, or `markdown`.
- `--fail-on, -p`: `breaking` (default), `unanalysed`, `risky`, or `none`.
- `--output, -o <file>`: writes formatted output to disk while preserving clean `stdout`.
- `--max-bytes <bytes>`: max spec file size (default `1048576` / 1 MB).
- `--help, -h` / `--version, -v`.

### Compatibility Policies & Exit Codes

| Policy (`--fail-on`) | Fails (exit `1`) when | Unanalysed handling |
| --- | --- | --- |
| `breaking` (default) | `breaking > 0` | Disclosed prominently with warning; never claimed proven compatible |
| `unanalysed` | `breaking > 0` or `unanalysed > 0` | Fails CI until reviewed |
| `risky` | `breaking > 0`, `unanalysed > 0`, or `risky > 0` | Fails CI on any non-safe finding |
| `none` | Never fails on findings | Always exits `0` when comparison succeeds |

| Exit code | Meaning |
| --- | --- |
| `0` | Comparison completed and selected policy passed |
| `1` | Comparison completed and selected policy failed |
| `2` | Invalid arguments, unreadable/oversized file, or invalid OpenAPI 3.0 spec |

### Reusable GitHub Actions Integration

This repository includes a reusable compatibility gate at [.github/workflows/contract-check.yml](.github/workflows/contract-check.yml) and an example PR workflow at [docs/examples/contract-gate.yml](docs/examples/contract-gate.yml):

- Operates within this repository by comparing two specification files from the **same checkout** (it does **not** automatically fetch the baseline spec from the target branch).
- Also supports manual triggering via `workflow_dispatch` (Actions tab → **Contract Compatibility Gate** → **Run workflow** with `baseline-path`, `candidate-path`, and `fail-on` inputs).
- Minimal permissions (`contents: read`).
- Uses `pull_request` (never `pull_request_target`) and passes inputs strictly through `env:` variables (no unsafe shell interpolation).
- Publishes the Markdown report to `$GITHUB_STEP_SUMMARY` and uploads it as an artifact even when the compatibility gate fails.
- Keeps the existing application CI workflow ([.github/workflows/ci.yml](.github/workflows/ci.yml)) and mandatory MongoDB integration tests (`REQUIRE_TEST_DB=1`) intact.

*(Note: Remote GitHub Actions execution has not run yet because this repository has not been pushed.)*

## Sample Demonstration Workflow

1. Open `http://localhost:5173` and verify the header displays **API connected**.
2. Under **Try a sample scenario**, click **Load and compare** on any built-in scenario:
   - **Breaking** (`orders-v1 → orders-v2-breaking`): `14` breaking, `1` risky (`Breaking`).
   - **Risky** (`orders-v1 → orders-v2-risky`): `11` risky (`Compatible with risks`).
   - **Safe** (`orders-v1 → orders-v2-safe`): `8` safe (`Compatible`).
   - **Identical** (`orders-v1 → orders-v1`): `0` differences (`Identical` — `"No differences found by the analysed rules."`).
3. On the **Breaking** report, click a row to inspect rule ID, migration recommendation, syntax-highlighted JSON evidence, line diff, and copy controls. Press `Escape` to close.
4. Test severity chips, method filter, text search, **Clear filters**, and **Download Markdown report**.
5. Open **History** to browse stored comparisons, filter by API name or verdict, and reopen reports.

---

## Testing & Verification Results

```powershell
# Backend unit + mandatory MongoDB integration tests (guarded disposable MongoDB)
cd server
$env:REQUIRE_TEST_DB="1"
$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017/specdiff_test"
npm.cmd test

# Backend quality checks
npm.cmd run lint
npm.cmd run format:check
npm.cmd audit --omit=dev

# Frontend tests, quality checks, contrast & production build
cd ..\client
npm.cmd test
npm.cmd run lint
npm.cmd run format:check
npm.cmd run contrast
npm.cmd run build
npm.cmd audit --omit=dev
```

Latest verified results (Engine `1.5.0`):

| Check | Result |
| --- | --- |
| Backend tests (`REQUIRE_TEST_DB=1`, real MongoDB, disposable DBs dropped) | **25/25 files, 297/297 passed** |
| Frontend tests (Vitest + React Testing Library) | **14/14 files, 83/83 passed** |
| Total automated tests | **380/380 passed** |
| ESLint & Prettier (`server` and `client`) | Passed (0 errors) |
| Frontend production build (`vite build`) | Passed |
| Token colour contrast (`npm.cmd run contrast`) | **31/31 pairs passed** |
| Production dependency audits (`--omit=dev`) | **0 vulnerabilities** (server & client) |
| Live headless Chrome Playwright verification (Engine `1.5.0`) | **16/16 passed** (`0` console errors, `0` unexpected 4xx/5xx responses) |
| Strict DB guard check (`REQUIRE_TEST_DB=1` with unreachable DB) | Verified (throws error instead of silently skipping) |

*(Note: When `REQUIRE_TEST_DB` is not `"1"` and MongoDB is unreachable, database integration test suites are skipped rather than falsely passed.)*

Detailed verification notes are recorded in [docs/FINAL_PROJECT_VERIFICATION.md](docs/FINAL_PROJECT_VERIFICATION.md).

---

## AI-Assisted Development Attribution

- **Claude Pro:** Project planning, initial project generation, premium frontend implementation, and independent source-level reviews (including the Engine `1.4.0` coverage review leading to Engine `1.5.0` and final cleanup verification).
- **ChatGPT:** Architecture planning, development coordination, independent review, and verification guidance.
- **Codex:** Local implementation, integration, debugging, and testing.
- **CodeZero (`frigga.code0`):** Completed all five genuine assessment review and planning activities (architecture review, correction planning, security review, frontend usability/accessibility review, and submission-readiness review). Sandbox restrictions prevented CodeZero from submitting plans or editing files directly.
- **Antigravity:** End-to-end audit, defect reproduction, implementation of Phases 1–3 fixes (Engines `1.2.0` → `1.5.0`, standalone CLI, reusable GitHub Actions gate, Docker Compose configuration, semantic version recommendations), automated test verification, live headless Chrome Playwright checks, and documentation cleanup.

Full honest attribution and activity summaries are in [docs/code0-log.md](docs/code0-log.md).

---

## Known Limitations & Security Boundaries

- **No authentication or authorization:** Designed for local/trusted environments. Do not expose directly to the public internet without adding authentication and TLS.
- **Multipart `encoding` limitation:** Multipart `encoding` objects inside media types are not currently compared by Engine `1.5.0`.
- **Legacy 3-field unique index:** Existing databases created prior to label-aware comparison identity retain their original `{ oldSpecId, newSpecId, engineVersion }` unique index without destructive migrations. Requesting the same spec pair with *different* version labels on such a legacy database returns `409 COMPARISON_LABEL_CONFLICT`.
- **Non-exhaustive compatibility analysis:** Schema composition (`allOf`, `oneOf`, `anyOf`, `not`), array `items` presence changes, unsupported constructs (`webhooks`, `security`, `callbacks`, `links`, `servers`, `operationId`, `deprecated`, parameter serialization, response headers), and non-JSON media-type schema changes are disclosed and classified conservatively as `unanalysed` (`Needs review`). An `Identical` verdict means **no differences were found by the analysed contract rules**.
- **Verification scope:** Automated contrast checking covers 31 token pairs; it is not a full WCAG/screen-reader certification. Full `100,000`-node comparison walk stress testing is not separately benchmarked. Docker Compose runtime execution and remote GitHub Actions execution remain pending (Docker is not installed locally; repo has not been pushed).
- **Rate limiting:** Applied to `POST /specs` and `POST /comparisons` only (default `60` requests per IP per `15` minutes).

---

## Documentation Index

- [docs/api.md](docs/api.md) — Endpoint reference, query parameters, DTOs, and error codes
- [docs/architecture.md](docs/architecture.md) — Layering, data model, comparison lifecycle, and production routing
- [docs/rules.md](docs/rules.md) — Complete comparison rules table
- [docs/code0-log.md](docs/code0-log.md) — Genuine CodeZero activity log and attribution
- [docs/FINAL_PROJECT_VERIFICATION.md](docs/FINAL_PROJECT_VERIFICATION.md) — Detailed verification report
- [INTEGRATION.md](INTEGRATION.md) — Local integration notes (marked historical where superseded)

## Licence

Not chosen yet. Both packages are marked `UNLICENSED`.
