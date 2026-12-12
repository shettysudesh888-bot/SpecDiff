# API reference

Base path: `/api`. Request bodies are JSON, except uploads (multipart) and the Markdown export (text). Every error uses one shape:

```json
{ "error": { "code": "SPEC_INVALID", "message": "Document is not a supported OpenAPI 3.0 file.", "details": [] } }
```

Query parameters are validated strictly. An unknown key, or a value out of range, returns 400 before any database access.

## Endpoints

| Method | Path | Purpose | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/health` | Database connection state. | 200 `{status:"ok",database:"connected",uptimeSeconds}` | 503 `{status:"degraded",database:"disconnected"}` |
| POST | `/specs` | Upload one spec. Multipart fields: `spec` (file), `apiName`, `versionLabel`. | 201 new, 200 when the same bytes already exist for this API name | 400, 413, 415, 422, 429, 503 |
| GET | `/specs?apiName=…&page=&limit=` | List specs for one API. `apiName` is required. | 200 `{items,page,limit,total,totalPages}` | 400, 503 |
| GET | `/specs/:id?include=document` | Read one spec. `include` is optional and accepts only `document`. | 200 | 400, 404, 503 |
| POST | `/comparisons` | Compare two specs. Body `{oldSpecId, newSpecId, oldVersionLabel?, newVersionLabel?}`. Optional version labels preserve requested labels across deduplicated specs. Same ID twice returns `Identical` when no unanalysed constructs differ. | 201 new, 200 existing completed (same labels & engine) | 400, 404, 409, 422, 429, 500, 503 |
| GET | `/comparisons?apiName=&verdict=&q=&page=&limit=` | History, newest first. `verdict` is repeatable; `q` searches API names without case sensitivity (maximum 100 characters). | 200 `{items,page,limit,total,totalPages}` | 400, 503 |
| GET | `/comparisons/:id` | One comparison. Non-completed comparisons return zeroed `summary`, `verdict: null`, empty `notAnalysed`, `durationMs: 0`, and safe public `failureMessage` when failed. | 200 | 400, 404, 503 |
| GET | `/comparisons/:id/changes` | Changes for a **completed** comparison (scoped to `publishedRunToken` when present), sorted breaking first. Query: `severity` and `method` (repeatable), `path` (prefix, max 500), `q` (search over message and path, max 200), `page`, `limit` (1 to 100, default 25). | 200 `{items,page,limit,total,totalPages}` | 400, 404, 409, 503 |
| GET | `/comparisons/:id/report.md` | Markdown report. Only for completed comparisons. | 200 `text/markdown` with an attachment header | 400, 404, 409, 503 |
| GET | `/samples` | Built-in sample list. | 200 `{items:[{name,label,fileName}]}` | |
| GET | `/samples/:name` | One built-in sample as YAML. Names are from an allow-list. | 200 | 400 |

## Field notes

- A **spec** exposes `id`, `apiName`, `versionLabel`, `format` (json or yaml), `openapiVersion`, `createdAt`, and `document` only with `include=document`.
- A **comparison** exposes `id`, `apiName`, `oldSpecId`, `newSpecId`, the two version labels, `engineVersion`, `scope`, `status` (pending, completed or failed), `verdict`, `summary` (`breaking`, `risky`, `unanalysed`, `safe`), `notAnalysed` (strings), `durationMs`, `failureMessage`, `createdAt`, and `completedAt` (null until completed).
- A **change** exposes `id`, `severity`, `ruleId`, `ruleTitle`, `category`, `method`, `path`, `location`, `oldValue`, `newValue`, `evidence`, `evidenceTruncated`, `keyword`, `changeKey`, `message`, and `suggestion`. Evidence has old and new sides with explicit `present`, `absent`, `null`, or `unavailable` state. Evidence text is capped at 8,000 characters; other text remains limited to 500. `changeKey` is a JSON-encoded array of identity fields. Some evidence cases are still under implementation.
- Rerun by posting the original `oldSpecId` and `newSpecId`; the server selects the engine version. A completed record for that pair and current engine is reused; an earlier-engine record remains in place.

This verdict covers only the rules and constructs SpecDiff analyses (engine version {engineVersion}). Constructs listed as not analysed, unanalysed changes, runtime behaviour, client code, and undocumented behaviour are outside this verdict. A Compatible verdict is not a guarantee that existing clients will work.

## Error codes

| Code | Status | Returned when |
| --- | --- | --- |
| VALIDATION_FAILED | 400 | A field, query, path or body fails validation, a JSON body is malformed, or a spec file cannot be parsed. Parse errors include the line and column. |
| UNSUPPORTED_MEDIA_TYPE | 415 | The uploaded file is not `.json`, `.yaml` or `.yml`. |
| FILE_TOO_LARGE | 413 | The upload exceeds `MAX_UPLOAD_BYTES` (1,048,576 by default). A file of exactly that size is accepted. |
| EXTERNAL_REF | 422 | A `$ref` does not start with `#/`. The message names the reference. |
| SPEC_UNSUPPORTED_VERSION | 422 | The `openapi` field is not `3.0.<digits>`. The message names the version found. |
| SPEC_INVALID | 422 | A local reference points to nothing, or the structure fails OpenAPI 3.0 validation. Up to five messages are returned in `details`. |
| API_NAME_MISMATCH | 422 | The two specs in a comparison belong to different APIs. |
| NOT_FOUND | 404 | The spec, comparison or route does not exist. |
| COMPARISON_IN_PROGRESS | 409 | The same pair is already running, or a competing retry claimed ownership. |
| COMPARISON_NOT_COMPLETE | 409 | Changes or a Markdown report were requested for a comparison that is not `completed`. |
| COMPARISON_LABEL_CONFLICT | 409 | A comparison for this spec pair already exists with different version labels under a legacy 3-field unique index. |
| RATE_LIMITED | 429 | More than `RATE_LIMIT_MAX` upload or comparison requests from one IP in 15 minutes. |
| DATABASE_UNAVAILABLE | 503 | MongoDB is not connected. The API stays up and retries in the background. |
| COMPARISON_FAILED | 500 | A comparison failed while its changes were written. The comparison is marked failed and can be run again. |
| INTERNAL_ERROR | 500 | Any other unexpected error. The message is generic; details go to the server log only. |

## Rate limiting

Only `POST /specs` and `POST /comparisons` are limited. Other routes are not limited in this version.
