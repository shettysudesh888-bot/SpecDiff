# SpecDiff

**Deterministic OpenAPI 3.0 Contract Comparison, Breaking-Change Detection & Release Governance Platform**

[![Node.js](https://img.shields.io/badge/Node.js-22.22.2%2B%20%7C%2024.15%2B%20%7C%2026%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-8-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Engine](https://img.shields.io/badge/Engine-1.5.0-4F46E5)](#comparison-engine--severity-classification)
[![Tests](https://img.shields.io/badge/Automated%20Tests-380%2F380%20Passing-067647)](#testing--verification-results)

SpecDiff is a full-stack **MERN** developer tool, **standalone CLI**, and **GitHub Actions contract compatibility gate** that analyses two versions of an OpenAPI `3.0.x` contract (JSON or YAML), detects breaking, risky, safe, and unanalysed changes using fixed deterministic rules (**Engine `1.5.0`**), recommends semantic version increments, stores comparison history in MongoDB, and exports Markdown reports.

Built for the **Frigga Cloud Software Developer Intern** technical assessment.

---

## Why SpecDiff?

### The Problem
API teams routinely ship contract updates—adding a required query parameter, narrowing an enum, changing a response property type, altering parameter serialization, or modifying non-JSON schemas—that silently break downstream consumers. Manually diffing large OpenAPI YAML/JSON files in pull requests is slow, error-prone, and misses direction-dependent compatibility rules (for example, adding an optional property is safe in a request, whereas removing a property is breaking in a response).

### The Solution & Practical Use Cases
SpecDiff replaces manual spec reviews with a **pure, deterministic rule engine** shared across three interfaces:
1. **Interactive Web Application:** Upload baseline and candidate specs, inspect severity summaries, filter findings, examine syntax-highlighted before/after JSON evidence with line diffs, review advisory SemVer bumps, and browse historical comparisons.
2. **Standalone CLI (`server/bin/specdiff.js`):** Run offline contract checks in local terminals or scripts without MongoDB, Express, or external AI APIs.
3. **GitHub Actions Contract Gate:** Enforce compatibility policies (`breaking`, `unanalysed`, `risky`, `none`) in CI and publish Markdown summaries directly to pull request runs.

### What Differentiates SpecDiff from Ordinary MERN Applications
- **Domain-specific algorithmic engine:** Rather than basic CRUD forms, `server/src/engine/` is a framework-free, pure-function OpenAPI `3.0.x` AST/schema comparator with cycle detection, recursion depth limits (`50`), and comparison budgets (`100,000` schema pairs).
- **Production concurrency & security discipline:** Atomic retry claiming and `runToken`/`publishedRunToken` fencing prevent stale workers from corrupting MongoDB results; context-aware `$ref` validation rejects external references (`422 EXTERNAL_REF`) while avoiding false positives on literal example payloads; sensitive strings are redacted from logs and never exposed in DTOs.
- **Multi-surface reuse:** The exact same engine powers the Express API, standalone CLI, and GitHub Actions workflow with zero rule duplication.

---

## Core Features

- **Spec Upload & Validation:** Drag-and-drop or file-picker upload for OpenAPI `3.0.x` `.json`, `.yaml`, and `.yml` files (up to `1 MiB` / `1,048,576` bytes) with independent client-side validation states, accessible `aria-invalid`/`aria-describedby` feedback, and predictable keyboard focus restoration.
- **Strict Reference & Format Guards:** Rejects OpenAPI `2.x` and `3.1`, malformed JSON/YAML (with line and column), empty/oversized uploads (`413`), and external `$ref` values (`422 EXTERNAL_REF`) via context-aware OpenAPI `3.0` traversal with external parser resolution disabled (`{ resolve: { external: false } }`).
- **Deterministic Engine `1.5.0`:**
  - Resolves local Path Item, parameter, request body, response, and schema `$ref` pointers.
  - Normalizes equivalent path templates (e.g., `/orders/{id}` ↔ `/orders/{orderId}`) without false removal/addition findings, while flagging parameter renames (`SD-U005`) and ambiguous template collisions.
  - Analyses paths, operations (`operationId`, `deprecated`), `servers` (document, path, operation), parameters (`style`, `explode`, `allowReserved`, `allowEmptyValue`, `content`), request bodies, responses (including header additions/removals/modifications), media types, non-JSON media-type schemas, schema/type presence, nested/recursive schemas, and directional constraints.
- **Advisory Semantic Version Recommendations:** Recommends `major`, `minor`, `patch`, `none`, or `review` bumps with pre-`1.0.0`, prerelease, non-SemVer, and insufficient-increment checks.
- **Evidence Inspector & Reports:** Summary cards, severity distribution bar, server-side search/severity/method/path filters, out-of-range pagination recovery, syntax-highlighted JSON evidence, line diff, copy controls, Markdown export, and responsive inspector (non-modal side panel on desktop `>= 1024px`, modal dialog with focus trapping on mobile `< 1024px`).
- **History & Engine Compatibility:** Label-aware comparison identity, automatic polling for pending comparisons, legacy `1.0.0`–`1.4.0` record preservation, one-click reruns preserving original version labels, and degraded-mode startup (`503` + background retry every `15s` if MongoDB is unreachable).

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, React Router 7, TanStack Query 5, Tailwind CSS v4, lucide-react, locally bundled `@fontsource-variable/inter` |
| **Backend** | Node.js (22.13+ / 24+), Express 5, Mongoose 9, MongoDB 8, Zod 4, Multer 2, swagger-parser, yaml, Helmet, CORS, express-rate-limit |
| **CLI & CI/CD** | Node `node:util` `parseArgs` (zero extra deps), GitHub Actions (`ci.yml`, `contract-check.yml`), Docker Compose + Nginx 1.27 Alpine |
| **Testing & Quality** | Vitest, Supertest, mongodb-memory-server, React Testing Library, jsdom, playwright-core, ESLint 10, Prettier 3 |

---

## System Architecture

```mermaid
flowchart LR
  UI["React 19 Client (Vite / Nginx)"] -->|"Relative /api requests"| API["Express 5 API"]
  API --> MW["Middleware: Helmet, CORS, Rate Limit, Multer, Zod"]
  MW --> CTRL["Controllers"]
  CTRL --> SVC["Services (runToken fencing, dedup, redaction)"]
  SVC --> ENG["Engine 1.5.0 (Pure Deterministic Rules & SemVer Advice)"]
  CLI["Standalone CLI (server/bin/specdiff.js)"] --> ENG
  GHA["GitHub Actions Contract Gate"] --> CLI
  SVC --> MODELS["Mongoose 9 Models (Spec, Comparison, Change)"]
  MODELS --> DB[("MongoDB 8")]
```

The comparison engine (`server/src/engine/`) has **zero dependencies** on Express, Mongoose, React, or external network services.

### End-to-End Application Workflow
1. **Upload & Guard:** Client validates file extension/size, then uploads specs via `POST /api/specs`. The server parses JSON/YAML, runs context-aware `$ref` validation, validates OpenAPI `3.0.x` structure, and deduplicates identical bytes per `apiName` while preserving requested `versionLabel` values.
2. **Atomic Execution:** `POST /api/comparisons` creates or atomically claims a comparison run with a unique `runToken`, runs `compareSpecs()` + `recommendSemver()`, writes `Change` documents tagged with `runToken` in batches of `500`, and atomically publishes `publishedRunToken`.
3. **Report & Export:** `ReportPage` polls automatically if `status === "pending"`, fetches server-filtered changes (`GET /api/comparisons/:id/changes`), renders syntax-highlighted evidence + advisory SemVer guidance, and exports Markdown (`GET /api/comparisons/:id/report.md`).

---

## Comparison Engine & Severity Classification

| Severity | Meaning | Example Rules |
| --- | --- | --- |
| **Breaking** | Existing clients can fail without migration | Operation/path removed (`SD-B001`), required parameter added (`SD-B003`), type changed (`SD-B008`), enum narrowed (`SD-B009`), response property removed (`SD-B010`), request constraint tightened (`SD-B012`) |
| **Risky** | Consumers may be affected; verify usage | Optional parameter removed (`SD-R001`), response enum added (`SD-R002`), response property became optional (`SD-R003`), response constraint relaxed (`SD-R008`) |
| **Unanalysed** | Engine cannot guarantee safety; manual review required | Composition keywords/discriminator (`SD-U001`), cycle/depth/budget limit (`SD-U002`), array `items` presence (`SD-U003`), `pattern`/`multipleOf`/`readOnly`/`writeOnly`/`deprecated` (`SD-U004`), unsupported constructs/`servers`/non-JSON schemas/path renames (`SD-U005`) |
| **Safe** | Backward-compatible under analysed rules | Operation/path added (`SD-S001`), optional parameter added (`SD-S002`), response property added (`SD-S003`), documentation-only (`SD-S007`), request constraint relaxed (`SD-S010`) |

**Verdict precedence:** `Breaking` > `Needs review` (any `unanalysed`) > `Compatible with risks` (any `risky`) > `Compatible` (`safe` only) > `Identical` (**no differences found by the analysed contract rules**). Full rules table: [docs/rules.md](docs/rules.md).

---

## Semantic Version Recommendations (Advisory)

Integrated across the Web report, API DTOs, Markdown export, and CLI outputs (`text`, `json`, `markdown`):

| Comparison Outcome | Pre-`1.0.0` (`0.y.z`) | Stable (`>= 1.0.0`) |
| --- | --- | --- |
| Breaking changes (`breaking > 0`) | `minor` (SemVer permits breaking in `0.x.y`) | `major` |
| Risky or unanalysed changes | `review` (manual review required) | `review` |
| Safe feature additions | `minor` | `minor` |
| Documentation-only (`SD-S007` only) | `patch` | `patch` |
| No analysed differences | `none` | `none` |

- When both labels are valid non-prerelease SemVer (optional leading `v`), SpecDiff checks bump sufficiency (`sufficient` vs. `insufficient`, e.g., `1.0.0 -> 1.0.1` with breaking changes warns `may be insufficient`).
- Prerelease (`1.0.0-alpha.1`) and non-SemVer (`v1`, `release-jan`) labels never trigger false mismatch warnings.
- Recommendations are **advisory only** and do not guarantee runtime compatibility.

---

## Standalone CLI Usage

Run SpecDiff directly against local JSON/YAML OpenAPI `3.0.x` files without MongoDB, Express, or external services:

- **--max-bytes** / default upload limit: `1,048,576` bytes (`1 MiB`).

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

| Policy (`--fail-on`) | Exits `1` when | Unanalysed findings | Exit codes |
| --- | --- | --- | --- |
| `breaking` (default) | `breaking > 0` | Disclosed with warning; never claimed proven compatible | `0` — Policy passed |
| `unanalysed` | `breaking > 0` or `unanalysed > 0` | Fails CI until reviewed | `1` — Policy violated |
| `risky` | `breaking > 0`, `unanalysed > 0`, or `risky > 0` | Fails CI on any non-safe change | `2` — Invalid input / error |
| `none` | Never fails on findings | Disclosed normally | |

---

## GitHub Actions Contract Gate

- **Application CI:** [.github/workflows/ci.yml](.github/workflows/ci.yml) runs ESLint, Prettier `format:check`, WCAG token `contrast`, mandatory MongoDB integration tests (`REQUIRE_TEST_DB=1` against `mongo:8`), client tests, and Vite production build.
- **Reusable Contract Gate:** [.github/workflows/contract-check.yml](.github/workflows/contract-check.yml) and example caller [docs/examples/contract-gate.yml](docs/examples/contract-gate.yml):
  - Operates within this repository by comparing two specification files from the **same checkout** (it does **not** automatically retrieve the baseline spec from the target branch).
  - Supports manual execution via `workflow_dispatch` (Actions tab -> **Contract Compatibility Gate** -> **Run workflow** with `baseline-path`, `candidate-path`, and `fail-on`).
  - Uses minimal `contents: read` permissions, `pull_request` (never `pull_request_target`), safe `env:` variable passing, `$GITHUB_STEP_SUMMARY` Markdown publishing, and report artifact upload.

---

## Docker Compose Configuration

[docker-compose.yml](docker-compose.yml) defines a multi-stage local stack:
- `mongo` (`mongo:8`): internal network only (no host port exposed), persistent `specdiff_mongo_data` volume, `mongosh` healthcheck.
- `server` (`server/Dockerfile`): Node 22 Alpine, non-root `node` user, `HOST=0.0.0.0`, `TRUST_PROXY=1` (single Nginx hop), waits for healthy MongoDB.
- `client` (`client/Dockerfile` + `client/nginx.conf`): builds Vite assets, serves via `nginx:1.27-alpine`, proxies `/api/` to `server:5000` on the same origin, and binds **localhost-only** (`127.0.0.1:8080:80`) because SpecDiff has no authentication.

```bash
docker compose up --build -d   # Start full stack on http://127.0.0.1:8080
docker compose ps              # Check container health
docker compose down            # Stop stack (preserves specdiff_mongo_data volume)
```

*(Note: `docker-compose.yml` is validated by automated tests; Docker is not installed on the local verification machine, so live container startup was not executed here.)*

---

## Project Directory Structure

```text
SpecDiff/
├── .github/workflows/        # Application CI (ci.yml) & reusable contract gate (contract-check.yml)
├── client/                   # React 19 + Vite 8 + Tailwind CSS v4 frontend
│   ├── src/api/              # Fetch/XHR client & typed endpoint wrappers
│   ├── src/components/       # Dropzone, ChangeTable, DetailPanel, FilterBar, JsonBlock, LineDiff
│   ├── src/pages/            # ComparePage, ReportPage, HistoryPage, NotFoundPage
│   ├── Dockerfile            # Multi-stage Vite build -> nginx:1.27-alpine
│   └── nginx.conf            # Same-origin /api/ proxy & SPA routing
├── server/                   # Express 5 + Mongoose 9 API + Standalone CLI
│   ├── bin/specdiff.js       # CLI entrypoint
│   ├── src/cli/              # Argument parsing, policies, text/json/markdown formatting
│   ├── src/engine/           # Pure Engine 1.5.0 (diffEngine, schemaDiff, constraints, refGuard, semverAdvice)
│   ├── src/models/           # Spec, Comparison, Change schemas
│   ├── src/services/         # Atomic runToken fencing, dedup, redaction, Markdown export
│   ├── samples/              # Built-in orders-v1 & v2 breaking/risky/safe specs
│   ├── tests/                # Unit, golden regression, CLI, HTTP & MongoDB integration tests
│   └── Dockerfile            # Multi-stage Node 22 Alpine (non-root user)
├── docs/                     # API, architecture, rules, Code0 log, verification report, screenshots
├── docker-compose.yml        # Local 3-container Compose stack
└── README.md
```

---

## API Endpoint Overview

Base path: `/api` (full specification in [docs/api.md](docs/api.md)).

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | API and MongoDB connection health (`200` ok / `503` degraded) |
| `POST` | `/specs` | Upload & validate OpenAPI `3.0.x` spec (`201` new / `200` dedup) |
| `GET` | `/specs` | List specs for an `apiName` (paginated) |
| `GET` | `/specs/:id` | Get spec metadata (`?include=document` for parsed JSON) |
| `POST` | `/comparisons` | Run or retrieve comparison (`201` new / `200` existing / `409` conflict) |
| `GET` | `/comparisons` | List comparison history with `apiName`, `verdict`, and `q` filters |
| `GET` | `/comparisons/:id` | Get comparison report metadata & `semverRecommendation` |
| `GET` | `/comparisons/:id/changes` | List filtered, paginated changes for a `completed` comparison |
| `GET` | `/comparisons/:id/report.md` | Download Markdown compatibility report |
| `GET` | `/samples` / `/samples/:name` | List or fetch built-in sample YAML specs |

---

## Installation & Running Locally

### Prerequisites
- **Node.js:** Server requires `^22.13.0 || >=24` (`server/package.json`); Client requires `^22.22.2 || ^24.15.0 || >=26.0.0` (`client/package.json`). Using Node `^22.22.2`, `^24.15.0`, or `>=26.0.0` satisfies both packages.
- **MongoDB:** Community `8.x` running locally on `127.0.0.1:27017` (or a MongoDB Atlas free-tier URI).
- **Platform verification status:** Full local execution, automated tests, and headless Chrome Playwright verification were tested on **Windows 11** (PowerShell, using `npm.cmd`). Linux/macOS commands below are standard equivalents (CI is configured for Ubuntu).

### Windows (PowerShell — tested)

**Terminal 1 — Backend API (`http://127.0.0.1:5000`):**

```powershell
git clone https://github.com/shettysudesh888-bot/SpecDiff.git
cd SpecDiff\server
copy .env.example .env          # Review MONGODB_URI and CLIENT_ORIGIN
npm.cmd ci
npm.cmd run dev
```

**Terminal 2 — Frontend UI (`http://localhost:5173`):**

```powershell
cd SpecDiff\client
npm.cmd ci
npm.cmd run dev
```

### Linux / macOS (bash/zsh — documented equivalent)

**Terminal 1 — Backend API (`http://127.0.0.1:5000`):**

```bash
git clone https://github.com/shettysudesh888-bot/SpecDiff.git
cd SpecDiff/server
cp .env.example .env            # Review MONGODB_URI and CLIENT_ORIGIN
npm ci
npm run dev
```

**Terminal 2 — Frontend UI (`http://localhost:5173`):**

```bash
cd SpecDiff/client
npm ci
npm run dev
```

Open `http://localhost:5173` (Vite proxies `/api` to `http://127.0.0.1:5000`). In production without Docker, serve `client/dist/` and reverse-proxy `/api` on the same origin; see [docs/architecture.md](docs/architecture.md).

### Sample Demonstration Workflow
1. Open `http://localhost:5173` and verify **API connected** in the header.
2. Under **Try a sample scenario**, click **Load and compare** on **Breaking**, **Risky**, **Safe**, or **Identical**.
3. On the **Breaking** report (`14` breaking, `1` risky), inspect the advisory SemVer banner, click any row to open the Evidence Inspector (JSON highlighting + line diff), filter by severity/method/search, and click **Download Markdown report**.
4. Open **History** to filter stored comparisons and reopen reports.

---

## Screenshots

| Compare Page (`1440px`) | Breaking Report (`Engine 1.5.0`) |
| :---: | :---: |
| ![Compare page](docs/screenshots/01-compare-1440.png) | ![Breaking report](docs/screenshots/02-breaking-report.png) |
| *Side-by-side baseline/candidate dropzones, validation, and built-in sample cards.* | *Verdict hero, severity summary cards, and distribution bar.* |

| Evidence Inspector (`1440px`) | Filtered Changes |
| :---: | :---: |
| ![Evidence inspector](docs/screenshots/03-breaking-evidence.png) | ![Filtered changes](docs/screenshots/06-filters.png) |
| *Rule details, migration recommendation, and syntax-highlighted before/after JSON.* | *Server-side severity, method, path prefix, and text search filtering.* |

| Comparison History | Mobile Compare (`375px`) |
| :---: | :---: |
| ![History page](docs/screenshots/05-history.png) | ![Mobile compare](docs/screenshots/04-compare-375.png) |
| *Stored MongoDB comparison history with verdict filters and severity badges.* | *Responsive single-column layout with mobile navigation drawer.* |

Additional captures (`02-risky-report.png`, `02-safe-report.png`, `02-identical-report.png`, `04-compare-768.png`, `04-compare-900.png`) are in [docs/screenshots/](docs/screenshots/).

---

## Testing & Verification Results

```powershell
# Backend unit, CLI, and mandatory MongoDB integration tests (guarded disposable DB)
cd server
$env:REQUIRE_TEST_DB="1"
$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017/specdiff_test"
npm.cmd test
npm.cmd run lint
npm.cmd run format:check
npm.cmd audit --omit=dev

# Frontend tests, lint, formatting, contrast, build & audit
cd ..\client
npm.cmd test
npm.cmd run lint
npm.cmd run format:check
npm.cmd run contrast
npm.cmd run build
npm.cmd audit --omit=dev
```

### Verified Local Results (Engine `1.5.0`)

| Check | Result | Status |
| --- | --- | --- |
| Backend unit, CLI & MongoDB integration tests (`REQUIRE_TEST_DB=1`) | **25/25 files, 297/297 passed** (disposable DBs dropped) | Locally verified |
| Frontend tests (Vitest + React Testing Library) | **14/14 files, 83/83 passed** | Locally verified |
| **Total automated tests** | **380 / 380 passed** | Locally verified |
| Accessibility token contrast (`npm.cmd run contrast`) | **31/31 token pairs passed** | Locally verified |
| ESLint & Prettier (`server` & `client`) | `0` errors, clean formatting | Locally verified |
| Vite production build | Built cleanly (`2.89s`) | Locally verified |
| Production dependency audits (`--omit=dev`) | **0 vulnerabilities** (`server` & `client`) | Locally verified |
| Live headless Chrome Playwright checks | SemVer banner, Markdown export, 4 samples, responsive, `0` console errors | Locally verified |

### Pending External Checks
- **Docker Compose runtime (`docker compose up --build -d`):** Not executed locally (Docker is not installed on the verification machine; `docker-compose.yml` structure is validated by tests).
- **Remote GitHub Actions runs (`.github/workflows/ci.yml`, `.github/workflows/contract-check.yml`):** Pending repository push.

Full details: [docs/FINAL_PROJECT_VERIFICATION.md](docs/FINAL_PROJECT_VERIFICATION.md).

---

## AI-Assisted Development & Genuine CodeZero Usage

This project satisfies the Frigga Cloud assessment requirement for genuine, transparent AI tool usage:

- **CodeZero (`frigga.code0`):** Completed all **five** genuine assessment review and planning activities (architecture review, defect analysis & planning, Engine `1.2.0` security review, Engine `1.3.0` frontend usability/accessibility review, and final submission-readiness review). Because CodeZero's sandbox prevented plan submission and direct repository edits, **CodeZero performed independent reviews and planning only**.
- **Claude Pro:** Project planning, initial project generation, premium frontend implementation, and independent source-level reviews (including the Engine `1.4.0` coverage review leading to Engine `1.5.0` and final cleanup review).
- **ChatGPT:** Architecture planning, development coordination, independent review, and verification guidance.
- **Codex:** Local implementation, integration, debugging, and testing.
- **Antigravity:** End-to-end audit, failing-first defect reproduction, Phases 1–3 implementation (Engines `1.2.0` → `1.5.0`, standalone CLI, GitHub Actions gate, Docker Compose, SemVer advice), automated test verification, live Chrome Playwright checks, and documentation cleanup.

Confirmed defects from independent AI reviews were reproduced with failing regression tests where applicable, implemented outside CodeZero's sandbox, and verified against automated test suites and MongoDB integration runs. Full activity details: [docs/code0-log.md](docs/code0-log.md).

---

## Known Limitations & Security Boundaries

- **No authentication or authorization:** Designed for local or trusted environments; Docker Compose binds the UI to `127.0.0.1:8080` only.
- **Non-exhaustive compatibility coverage:** Schema composition (`allOf`, `oneOf`, `anyOf`, `not`), array `items` presence, multipart `encoding` objects, `discriminator`, and `unanalysed` constructs are not guaranteed compatible. `Identical` means **no differences were found by the analysed contract rules**.
- **Legacy 3-field unique index:** Pre-existing databases retaining `{ oldSpecId, newSpecId, engineVersion }` without destructive migration return `409 COMPARISON_LABEL_CONFLICT` when requesting different version labels for an already-compared spec pair.
- **Accessibility & stress bounds:** Contrast checking covers 31 token pairs (not full WCAG/screen-reader certification). Full `100,000`-node comparison walk stress testing is not separately benchmarked.
- **Rate limiting:** Enforced on `POST /specs` and `POST /comparisons` (`60` requests per IP per `15` minutes by default).

---

## Author

**Sudesh S Shetty**  
MSc Data Science | Dayananda Sagar University, Bengaluru

[![GitHub](https://img.shields.io/badge/GitHub-shettysudesh888--bot-181717?logo=github&logoColor=white)](https://github.com/shettysudesh888-bot)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Sudesh%20S%20Shetty-0A66C2?logo=linkedin&logoColor=white)](https://www.linkedin.com/in/sudesh-s-shetty-061838319/)

- **Project Repository:** [https://github.com/shettysudesh888-bot/SpecDiff](https://github.com/shettysudesh888-bot/SpecDiff)

---

## Licence

This project is currently unlicensed. Both packages are marked `UNLICENSED`.
