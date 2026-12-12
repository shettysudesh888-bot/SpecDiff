# SpecDiff premium frontend: upgrade notes

Built on SpecDiff_Current_Frontend.zip (12 Dec 2026). JavaScript is kept (no TypeScript migration).
No backend file, API call, request shape or response field was changed.

## What changed

- **Design system**: navy, white, slate and indigo tokens in `src/index.css`; shared button, input
  and card classes in `src/lib/ui.js`; validated severity chart fills; JSON syntax token colours.
  All 31 text/background pairs in `scripts/contrast.js` pass WCAG AA (4.5:1).
- **Shell**: SpecDiff logo mark and favicon, navy sidebar with active indicator (icon rail at
  768 to 1023 px, drawer on phones), sticky header with breadcrumbs, live API status pill backed by
  `GET /api/health` (database state and last-check time from the response only).
- **Compare**: baseline and candidate cards, drag-and-drop with drag state, drop-to-replace,
  file type and size details, Replace and Remove, API name and version fields with inline errors,
  live step indicator, staged progress (upload old, upload new, analyse), error banner, four sample
  scenarios with per-card loading state.
- **Report**: verdict hero with icon, explanation, scope and metadata (API, versions, engine,
  duration, created, completed), copy-link and Markdown export, severity cards that filter,
  severity distribution bar with a text legend, filter bar (search, path prefix, method, severity
  chips), method badges, responsive table with row click and arrow-key navigation, pagination with
  ranges. The method filter is now kept in the URL like the other filters.
- **Evidence inspector**: header with severity, category and rule, location with JSON pointer,
  migration recommendation, before and after blocks with JSON highlighting (text is never altered),
  numbered unified diff with + and − markers, copy buttons with confirmation, explicit handling of
  present, absent, null, unavailable and truncated evidence, `$ref` notice, earlier-engine notice.
  Full-screen sheet on phones, sticky side panel from 1024 px, focus trap, Escape to close, focus
  returns to the row.
- **History**: comparison column, verdict badges, severity count pills, engine version with an
  "Earlier" marker for 1.0.0, pending and failed rows, search and verdict filter (both now in the
  URL), skeleton loading, empty state, pagination.
- **Robustness**: History no longer crashes when the list response has no `items`; failed
  comparisons show the stored `failureMessage` when present.

## Removed

Unused Vite template files: `public/icons.svg`, `src/assets/hero.png`, `src/assets/vite.svg`,
`src/components/PlaceholderPage.jsx` (the Not found page no longer uses it), and the two local log
files.

## Tests

The 40 original tests are unchanged and pass. 35 regression tests were added in
`src/__tests__/premiumLib.test.js`, `premiumComponents.test.jsx` and `premiumPages.test.jsx`.

## Integration notes

- `scripts/verify-browser.js` still targets Chrome on Windows and port 5174; its selectors
  (headings, "Load and compare", "Verdict: …", "Download Markdown report", "Method", "Search
  messages and paths", "Search API name", "Verdict", "Menu", "Navigation") are preserved.
- `npm run contrast` writes to `../docs/accessibility.md`, as before.
