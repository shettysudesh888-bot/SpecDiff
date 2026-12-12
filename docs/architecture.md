# Architecture

## Layers

1. **Engine** (`server/src/engine`). Pure functions with no I/O and no framework imports. `parseSpec.js` parses JSON or YAML. `refGuard.js` rejects external references on the parsed document using context-aware traversal (ignoring prose/example data fields). `validateSpec.js` checks the version, dangling references and structure with external resolution disabled (`resolve: { external: false }`). `diffEngine.js` resolves local Path Item references and walks paths, operations, parameters, bodies, responses, media types, and unsupported construct changes. `schemaDiff.js` compares schemas with cycle detection, a depth limit of 50, and a budget of 100,000 schema pairs. `classify.js` maps each raw difference to a rule. `reportMarkdown.js` renders the report. `index.js` ties these together.
2. **Services** (`server/src/services`). `specService.js` uploads and deduplicates specs. `comparisonService.js` runs comparisons and writes changes in batches of 500. `reportService.js` builds the Markdown report. `sampleService.js` serves built-in samples from an allow-list.
3. **HTTP** (`server/src/routes`, `controllers`, `middleware`). zod validation of every query, path and body, multer for uploads, rate limiting on the two POST routes, and one error handler that returns `{error:{code,message,details}}`.
4. **Client** (`client/src`). React 19 with React Router for pages and TanStack Query for server state. `api/` holds the fetch layer and XMLHttpRequest upload with progress. `components/` holds presentational pieces. `pages/` holds the Compare, Report (including advisory semantic version recommendation banner), and History screens.
5. **Standalone CLI** (`server/bin/specdiff.js`, `server/src/cli/runCli.js`). Directly reuses Engine `1.5.0` without MongoDB, Express, or external AI APIs. Supports `text`/`json`/`markdown` outputs, configurable `--fail-on` policies, `--output`, and exit codes `0`/`1`/`2`.
6. **GitHub Actions Gate** (`.github/workflows/contract-check.yml`, `docs/examples/contract-gate.yml`). Reusable `workflow_call` / `workflow_dispatch` gate operating within the same checkout (does not auto-fetch baseline from target branch) with minimal `contents: read` permissions and safe `env:` inputs.
7. **Docker Compose** (`docker-compose.yml`, `server/Dockerfile`, `client/Dockerfile`, `client/nginx.conf`). Multi-stage deployment keeping MongoDB internal-only (`specdiff_mongo_data` volume), configuring `HOST=0.0.0.0` and `TRUST_PROXY=1` on `server`, and binding `client` localhost-only (`127.0.0.1:8080:80`).
8. **Semantic Version Recommendations** (`server/src/engine/semverAdvice.js`). Pure advisory helper (`major`/`minor`/`patch`/`none`/`review`) integrated into `Comparison` persistence/DTO (with fallback reading persisted rule IDs for historical safe-only records), Markdown export, CLI, and `ReportPage.jsx`.

## Startup and degraded mode

The server starts even when MongoDB is unreachable. `config/db.js` makes five attempts, two seconds apart. If they all fail, the API keeps serving: `/api/health` returns 503 with `status: degraded`, and any route that needs the database returns 503 `DATABASE_UNAVAILABLE`. A background timer retries every 15 seconds until MongoDB is reachable. Requests that fail validation return 400 before the database is consulted.

## Data model

- `specs` is unique on `apiName` and `contentHash`, with an index on `apiName` and `createdAt`. It stores the parsed document as JSON text. Deduplicated uploads return the requested `versionLabel` in the HTTP response DTO without mutating the stored `Spec` document.
- `comparisons` is unique on `(oldSpecId, newSpecId, engineVersion, oldVersionLabel, newVersionLabel)` in new databases, with an index on `apiName` and `createdAt`. Existing databases retaining the legacy 3-field unique index `{ oldSpecId, newSpecId, engineVersion }` are preserved without destructive migrations; requesting a different label pair for the same specs on such a database returns `409 COMPARISON_LABEL_CONFLICT`.
- `comparisons` also stores `runToken` (active worker ownership) and `publishedRunToken` (immutable token of the winning completed run). Failed runs store and return a safe public message (`"The comparison failed. Run it again."`) while redacted diagnostics stay in server logs.
- `changes` carries optional `runToken` and is indexed on `(comparisonId, severityRank, _id)`, `(comparisonId, severity, _id)`, `(comparisonId, path)`, `(comparisonId, changeKey)`, and `(comparisonId, runToken)`. Its `category` enum includes `"unsupported"` for `SD-U005`.

Engine `1.3.0` captures evidence from parsed input without intentionally expanding reference objects. `evidence.js` serialises into a bounded output with cycle, depth, per-value node, measurement and per-comparison budgets. Legacy `1.0.0`, `1.1.0`, and `1.2.0` records remain stored untouched; changes without evidence receive an unavailable state at the DTO boundary, and completed comparisons without `publishedRunToken` remain readable.

## Comparison lifecycle

A comparison is written atomically: `pending` (with a unique `runToken`), staged `changes` tagged with `runToken` in batches of 500, and atomic publication transitioning to `completed` with `publishedRunToken = runToken`. Only the winning worker's rows are exposed by `GET /api/comparisons/:id/changes` and `GET /api/comparisons/:id/report.md` (non-completed comparisons return `409 COMPARISON_NOT_COMPLETE`). If a worker loses ownership or fails, it deletes only its own `runToken` rows; retries of `failed` or stale `pending` comparisons (10 minutes) claim ownership atomically via `findOneAndUpdate` using `mongoose.trusted({ $lt: staleBefore })`.

## Verdict

- **Identical:** no changes. This includes a spec compared with itself.
- **Breaking:** at least one breaking change.
- **Needs review:** no breaking changes, but at least one unanalysed change.
- **Compatible with risks:** only risky and safe changes.
- **Compatible:** safe changes only.

## Production same-origin API routing

The built client (`client/dist/`) sends all API requests to relative `/api/...` paths. In development, Vite proxies `/api` to `http://127.0.0.1:5000` (`client/vite.config.js`). In production, you must serve `client/dist/` and reverse-proxy `/api` to the Node API on the **same origin** (with SPA fallback to `index.html` for non-`/api` routes):

- **nginx example:**
  - `location /api/ { proxy_pass http://127.0.0.1:5000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }`
  - `location / { root /path/to/client/dist; try_files $uri $uri/ /index.html; }`
- Set `CLIENT_ORIGIN` in `server/.env` to the exact public origin (e.g., `https://specdiff.example.com`) so CORS headers remain restricted.
- Never serve the API directly on a different origin without configuring an explicit reverse proxy or updating the API base URL and CORS origin.
