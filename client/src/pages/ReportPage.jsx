import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CircleCheck,
  CircleHelp,
  Download,
  Equal,
  Link2,
  ListFilter,
  Loader2,
  OctagonAlert,
  RotateCw,
  SearchX,
  TriangleAlert,
} from "lucide-react";
import { createComparison, getComparison, listChanges, reportUrl } from "../api/endpoints.js";
import ChangeTable from "../components/ChangeTable.jsx";
import DetailPanel from "../components/DetailPanel.jsx";
import FilterBar from "../components/FilterBar.jsx";
import Pagination from "../components/Pagination.jsx";
import SeverityDistribution from "../components/SeverityDistribution.jsx";
import SummaryCards from "../components/SummaryCards.jsx";
import VerdictBadge from "../components/VerdictBadge.jsx";
import { PAGE_SIZE } from "../lib/limits.js";
import {
  readFilters,
  readMethod,
  toggleSeverity,
  withMethod,
  writeFilters,
} from "../lib/changeFilters.js";
import { useDebouncedValue } from "../lib/useDebouncedValue.js";
import { formatDateTime, formatDuration, isLegacyEngine } from "../lib/format.js";
import { btnPrimary, btnSecondary } from "../lib/ui.js";
import { ApiError } from "../api/client.js";
import { Banner, EmptyState, LoadingState, SkeletonRows } from "../components/States.jsx";

const VERDICT_HERO = {
  Breaking: {
    icon: OctagonAlert,
    accent: "border-l-breaking",
    iconTone: "bg-[#FEF3F2] text-breaking",
  },
  "Needs review": {
    icon: CircleHelp,
    accent: "border-l-unanalysed",
    iconTone: "bg-[#F2F4F7] text-unanalysed",
  },
  "Compatible with risks": {
    icon: TriangleAlert,
    accent: "border-l-risky",
    iconTone: "bg-[#FFFAEB] text-risky",
  },
  Compatible: { icon: CircleCheck, accent: "border-l-safe", iconTone: "bg-[#ECFDF3] text-safe" },
  Identical: { icon: Equal, accent: "border-l-safe", iconTone: "bg-[#ECFDF3] text-safe" },
};

function explainVerdict(record) {
  switch (record.verdict) {
    case "Breaking":
      return `${record.summary.breaking} breaking change(s) will affect existing clients. Do not release without a migration plan.`;
    case "Needs review":
      return "Some changes require manual review before release.";
    case "Compatible with risks":
      return "Some changes may affect consumers; review the risks before release.";
    case "Compatible":
      return "No findings for the analysed rules. This is not a compatibility guarantee; see the not-analysed list.";
    default:
      return "No differences were found by the analysed rules.";
  }
}

export default function ReportPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readFilters(searchParams);
  const method = readMethod(searchParams);

  const [pathInput, setPathInput] = useState(filters.path);
  const [searchInput, setSearchInput] = useState(filters.q);
  const debouncedPath = useDebouncedValue(pathInput, 300);
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [selected, setSelected] = useState(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const rerun = useMutation({
    mutationFn: createComparison,
    onSuccess: (result) => navigate(`/comparisons/${result.id}`),
  });

  const comparison = useQuery({
    queryKey: ["comparison", id],
    queryFn: ({ signal }) => getComparison(id, { signal }),
    retry: false,
    refetchInterval: (query) => (query.state.data?.status === "pending" ? 2000 : false),
  });

  const changes = useQuery({
    queryKey: ["changes", id, filters.severity, method, filters.path, filters.q, filters.page],
    queryFn: ({ signal }) =>
      listChanges(
        id,
        {
          severity: filters.severity,
          method,
          path: filters.path,
          q: filters.q,
          page: filters.page,
          limit: PAGE_SIZE,
        },
        { signal },
      ),
    enabled: comparison.isSuccess && comparison.data.status === "completed",
    placeholderData: (previous) => previous,
  });

  // Push debounced text into the URL and reset to page 1 when the text changes.
  useEffect(() => {
    if (debouncedPath !== pathInput || debouncedSearch !== searchInput) return;
    if (debouncedPath !== filters.path || debouncedSearch !== filters.q) {
      setSearchParams(
        withMethod(
          writeFilters({ ...filters, path: debouncedPath, q: debouncedSearch, page: 1 }),
          method,
        ),
        { replace: true },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedPath, debouncedSearch]);

  useEffect(() => {
    if (!linkCopied) return undefined;
    const timer = setTimeout(() => setLinkCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [linkCopied]);

  if (comparison.isPending) {
    return <LoadingState label="Loading comparison…" />;
  }
  if (comparison.isError) {
    const missing = comparison.error instanceof ApiError && comparison.error.status === 404;
    return (
      <div className="mx-auto max-w-3xl">
        <Banner
          tone="error"
          title={
            missing ? "This comparison does not exist." : "This comparison could not be loaded."
          }
          message={describe(comparison.error)}
          action={
            missing ? (
              <Link to="/history" className="mt-2 w-fit font-semibold text-primary hover:underline">
                Back to History
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => comparison.refetch()}
                className={`${btnSecondary} mt-2 w-fit`}
              >
                <RotateCw aria-hidden="true" size={14} />
                Retry
              </button>
            )
          }
        />
      </div>
    );
  }

  const record = comparison.data;

  if (record.status === "pending") {
    return <LoadingState label="This comparison is still running…" />;
  }
  if (record.status === "failed") {
    return (
      <div className="mx-auto max-w-3xl">
        <Banner
          tone="error"
          title="The comparison failed."
          message={`${record.failureMessage ? `${record.failureMessage} ` : ""}Run the comparison again from the Compare page. The earlier attempt is reset automatically.`}
          action={
            <Link to="/" className="mt-2 w-fit font-semibold text-primary hover:underline">
              Go to Compare
            </Link>
          }
        />
      </div>
    );
  }

  const data = changes.data;
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = data?.items ?? [];
  const selectedChange = items.find((change) => change.id === selected?.id) ?? null;
  const hero = VERDICT_HERO[record.verdict] ?? VERDICT_HERO["Needs review"];
  const HeroIcon = hero.icon;
  const duration = formatDuration(record.durationMs);
  const filtered = filters.severity.length > 0 || method || filters.path || filters.q;

  function updateFilters(next, nextMethod = method) {
    setSearchParams(withMethod(writeFilters({ ...filters, ...next }), nextMethod), {
      replace: true,
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
    } catch {
      setLinkCopied(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="flex items-center gap-2 text-sm text-muted">
            <span className="rounded-md bg-surface px-2 py-0.5 font-mono text-xs font-semibold text-text ring-1 ring-border">
              {record.apiName}
            </span>
            <span>Comparison report</span>
          </p>
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl font-semibold tracking-tight sm:text-[28px]">
            <span>
              {record.oldVersionLabel} to {record.newVersionLabel}
            </span>
            <VerdictBadge verdict={record.verdict} />
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={copyLink} className={btnSecondary}>
            {linkCopied ? (
              <Check aria-hidden="true" size={15} className="text-safe" />
            ) : (
              <Link2 aria-hidden="true" size={15} />
            )}
            <span aria-live="polite">{linkCopied ? "Link copied" : "Copy link"}</span>
          </button>
          <a href={reportUrl(id)} download className={btnPrimary}>
            <Download aria-hidden="true" size={16} />
            Download Markdown report
          </a>
        </div>
      </header>

      <section
        aria-label="Verdict explanation"
        className={`grid gap-0 overflow-hidden rounded-xl border border-l-4 border-border bg-surface shadow-card lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] ${hero.accent}`}
      >
        <div className="flex gap-4 p-5 sm:p-6">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${hero.iconTone}`}
          >
            <HeroIcon aria-hidden="true" size={22} />
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <h2 className="text-lg font-semibold">{record.verdict}</h2>
            <p className="text-sm text-text">{explainVerdict(record)}</p>
            {record.scope ? <p className="text-sm text-muted">{record.scope}</p> : null}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border bg-subtle p-5 text-sm sm:p-6 lg:border-t-0 lg:border-l">
          <Meta label="API">
            <span className="font-mono text-xs">{record.apiName}</span>
          </Meta>
          <Meta label="Versions">
            <span className="inline-flex items-center gap-1.5">
              {record.oldVersionLabel}
              <ArrowRight aria-hidden="true" size={12} className="text-faint" />
              <span className="sr-only">to</span>
              {record.newVersionLabel}
            </span>
          </Meta>
          <Meta label="Engine">
            <span className="inline-flex items-center gap-1.5">
              <span className="font-mono text-xs">v{record.engineVersion}</span>
              {isLegacyEngine(record.engineVersion) ? (
                <span className="rounded bg-[#FFFAEB] px-1.5 py-px text-[10px] font-semibold text-risky ring-1 ring-risky/20">
                  Earlier engine
                </span>
              ) : null}
            </span>
          </Meta>
          {duration ? <Meta label="Duration">{duration}</Meta> : null}
          <Meta label="Created">{formatDateTime(record.createdAt)}</Meta>
          {record.completedAt ? (
            <Meta label="Completed">{formatDateTime(record.completedAt)}</Meta>
          ) : null}
        </dl>
      </section>

      {record.semverRecommendation ? (
        <Banner
          tone={record.semverRecommendation.status === "insufficient" ? "error" : "info"}
          title={`Semantic version advice: ${record.semverRecommendation.bump}${
            record.semverRecommendation.suggestedVersion
              ? ` (${record.semverRecommendation.suggestedVersion})`
              : ""
          }`}
          message={`${record.semverRecommendation.reason} ${record.semverRecommendation.disclaimer}`}
        />
      ) : null}

      {isLegacyEngine(record.engineVersion) ? (
        <Banner
          tone="info"
          title="Earlier engine report"
          message="This report was produced by engine 1.0.0, which did not record change evidence. Run the comparison again with the current engine to see evidence and the newer checks. The current engine may find additional changes."
          action={
            <button
              type="button"
              disabled={rerun.isPending}
              onClick={() =>
                rerun.mutate({
                  oldSpecId: record.oldSpecId,
                  newSpecId: record.newSpecId,
                  oldVersionLabel: record.oldVersionLabel,
                  newVersionLabel: record.newVersionLabel,
                })
              }
              className={`${btnPrimary} mt-2 w-fit`}
            >
              {rerun.isPending ? (
                <Loader2 aria-hidden="true" size={15} className="animate-spin" />
              ) : (
                <RotateCw aria-hidden="true" size={15} />
              )}
              {rerun.isPending ? "Running comparison…" : "Run comparison again"}
            </button>
          }
        />
      ) : null}
      {rerun.isError ? (
        <Banner
          tone="error"
          title="The comparison could not be rerun."
          message={describe(rerun.error)}
        />
      ) : null}

      <SummaryCards
        summary={record.summary}
        selected={filters.severity}
        onToggle={(severity) =>
          updateFilters({ severity: toggleSeverity(filters.severity, severity), page: 1 })
        }
      />
      <SeverityDistribution summary={record.summary} />

      {record.notAnalysed?.length ? (
        <Banner
          tone="info"
          title={`${record.notAnalysed.length} construct(s) in this document are not analysed.`}
          message={record.notAnalysed.join(", ")}
        />
      ) : null}

      <section aria-labelledby="changes-title" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="changes-title" className="flex items-center gap-2 text-base font-semibold">
            <ListFilter aria-hidden="true" size={17} className="text-muted" />
            Changes
          </h2>
          {changes.isFetching && !changes.isPending ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted">
              <Loader2 aria-hidden="true" size={13} className="animate-spin" />
              Updating
            </span>
          ) : null}
        </div>

        <FilterBar
          severities={filters.severity}
          onToggleSeverity={(severity) =>
            updateFilters({ severity: toggleSeverity(filters.severity, severity), page: 1 })
          }
          method={method}
          onMethodChange={(value) => updateFilters({ page: 1 }, value)}
          path={pathInput}
          onPathChange={setPathInput}
          search={searchInput}
          onSearchChange={setSearchInput}
          onClear={() => {
            setPathInput("");
            setSearchInput("");
            setSearchParams(new URLSearchParams(), { replace: true });
          }}
        />

        <div
          className={`grid grid-cols-[minmax(0,1fr)] items-start gap-6 ${
            selectedChange
              ? "lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_460px]"
              : ""
          }`}
        >
          <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
            {changes.isPending ? (
              <SkeletonRows label="Loading changes…" />
            ) : changes.isError ? (
              <Banner
                tone="error"
                title="The changes could not be loaded."
                message={describe(changes.error)}
                action={
                  <button
                    type="button"
                    onClick={() => changes.refetch()}
                    className={`${btnSecondary} mt-2 w-fit`}
                  >
                    <RotateCw aria-hidden="true" size={14} />
                    Retry
                  </button>
                }
              />
            ) : items.length === 0 && filters.page > pageCount && total > 0 ? (
              <EmptyState
                icon={SearchX}
                title={`Page ${filters.page} is out of range.`}
                message={`There are ${total} matching change(s) across ${pageCount} page(s).`}
                action={
                  <button
                    type="button"
                    onClick={() => updateFilters({ page: pageCount })}
                    className={btnPrimary}
                  >
                    {pageCount === 1 ? "Go to page 1" : `Go to page ${pageCount}`}
                  </button>
                }
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon={record.verdict === "Identical" ? Equal : SearchX}
                title={
                  record.verdict === "Identical"
                    ? "No differences found by the analysed rules."
                    : "No changes match these filters."
                }
                message={
                  record.verdict === "Identical"
                    ? "SpecDiff found no differences across the rules it analyses. See the verdict scope above for constructs outside this check."
                    : filtered
                      ? "Clear a filter or change the search to see more results."
                      : "The analysed rules did not record any changes for this comparison."
                }
              />
            ) : (
              <>
                <ChangeTable
                  items={items}
                  selectedId={selectedChange?.id}
                  compact={Boolean(selectedChange)}
                  onSelect={(change) => setSelected(change)}
                />
                <Pagination
                  page={filters.page}
                  pageCount={pageCount}
                  total={total}
                  pageSize={PAGE_SIZE}
                  noun="matching changes"
                  onPage={(page) => updateFilters({ page })}
                />
              </>
            )}
          </div>

          <DetailPanel
            change={selectedChange}
            engineVersion={record.engineVersion}
            onClose={() => setSelected(null)}
          />
        </div>
      </section>
    </div>
  );
}

function Meta({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 truncate font-medium text-text">{children}</dd>
    </div>
  );
}

function describe(error) {
  if (error instanceof ApiError) {
    return error.message;
  }
  return "Check that the API is running, then try again.";
}
