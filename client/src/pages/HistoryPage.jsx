import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  FilterX,
  GitCompareArrows,
  History,
  Loader2,
  RotateCw,
  Search,
} from "lucide-react";
import { listComparisons } from "../api/endpoints.js";
import Pagination from "../components/Pagination.jsx";
import VerdictBadge from "../components/VerdictBadge.jsx";
import { SEVERITY_STYLES } from "../lib/severityStyles.js";
import { Banner, EmptyState, SkeletonRows } from "../components/States.jsx";
import { PAGE_SIZE } from "../lib/limits.js";
import { formatDateTime, isLegacyEngine, SEVERITY_LABELS, SEVERITY_ORDER } from "../lib/format.js";
import { useDebouncedValue } from "../lib/useDebouncedValue.js";
import { btnPrimary, btnSecondary, fieldLabel, inputBase } from "../lib/ui.js";

const VERDICTS = [
  "Breaking",
  "Needs review",
  "Compatible with risks",
  "Compatible",
  "Identical",
  "Pending",
  "Failed",
];

export default function HistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const verdictParam = searchParams.get("verdict") ?? "";
  const verdict = VERDICTS.includes(verdictParam) ? verdictParam : "";
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const q = useDebouncedValue(search, 300);

  function writeParams(next) {
    const merged = { page, q, verdict, ...next };
    const params = new URLSearchParams();
    if (merged.page > 1) params.set("page", String(merged.page));
    if (merged.q) params.set("q", merged.q);
    if (merged.verdict) params.set("verdict", merged.verdict);
    setSearchParams(params, { replace: true });
  }

  // The debounced search goes into the URL and resets to page 1.
  useEffect(() => {
    if (q !== search) return;
    if ((searchParams.get("q") ?? "") !== q) writeParams({ q, page: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const history = useQuery({
    queryKey: ["comparisons", page, q, verdict],
    queryFn: ({ signal }) => listComparisons({ page, limit: PAGE_SIZE, q, verdict }, { signal }),
    placeholderData: (previous) => previous,
  });

  const filtered = Boolean(search || verdict);
  const totalPages = Math.max(1, history.data?.totalPages ?? 1);
  const items = history.data?.items ?? [];
  const total = history.data?.total ?? items.length;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">Reports</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">History</h1>
          <p className="text-sm text-muted">Every stored comparison, newest first.</p>
        </div>
        <Link to="/" className={`${btnPrimary} self-start sm:self-auto`}>
          <GitCompareArrows aria-hidden="true" size={16} />
          New comparison
        </Link>
      </header>

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-end">
        <label className={`flex min-w-0 flex-1 flex-col gap-1.5 ${fieldLabel}`}>
          Search API name
          <span className="relative">
            <Search
              aria-hidden="true"
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
            />
            <input
              type="search"
              className={`${inputBase} pl-9`}
              value={search}
              maxLength={100}
              placeholder="orders"
              onChange={(event) => setSearch(event.target.value)}
            />
          </span>
        </label>
        <label className={`flex flex-col gap-1.5 sm:w-56 ${fieldLabel}`}>
          Verdict
          <select
            className={inputBase}
            value={verdict}
            onChange={(event) => writeParams({ verdict: event.target.value, page: 1 })}
          >
            <option value="">All verdicts</option>
            {VERDICTS.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={!filtered}
          onClick={() => {
            setSearch("");
            setSearchParams(new URLSearchParams(), { replace: true });
          }}
          className={btnSecondary}
        >
          <FilterX aria-hidden="true" size={15} />
          Clear filters
        </button>
      </div>

      {history.isPending ? (
        <SkeletonRows rows={6} label="Loading history…" />
      ) : history.isError ? (
        <Banner
          tone="error"
          title="History could not be loaded."
          message={`${history.error.message} Check that the API is running, then retry.`}
          action={
            <button
              type="button"
              onClick={() => history.refetch()}
              className={`${btnSecondary} mt-2 w-fit`}
            >
              <RotateCw aria-hidden="true" size={14} />
              Retry
            </button>
          }
        />
      ) : items.length === 0 && page > totalPages && total > 0 ? (
        <EmptyState
          icon={History}
          title={`Page ${page} is out of range.`}
          message={`There are ${total} matching comparison(s) across ${totalPages} page(s).`}
          action={
            <button
              type="button"
              onClick={() => writeParams({ page: totalPages })}
              className={btnPrimary}
            >
              {totalPages === 1 ? "Go to page 1" : `Go to page ${totalPages}`}
            </button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title={filtered ? "No comparisons match these filters." : "No comparisons yet."}
          message={
            filtered
              ? "Clear the filters or try another API name."
              : "Compare two specs on the Compare page and the result will appear here."
          }
          action={
            <Link to="/" className={btnPrimary}>
              Compare specs
            </Link>
          }
        />
      ) : (
        <>
          <div className="relative overflow-x-auto rounded-xl border border-border bg-surface shadow-card">
            {history.isFetching ? (
              <span className="absolute top-3 right-3 text-muted">
                <Loader2 aria-hidden="true" size={14} className="animate-spin" />
                <span className="sr-only">Updating</span>
              </span>
            ) : null}
            <table className="min-w-full text-left text-sm">
              <caption className="sr-only">Stored comparisons with severity counts</caption>
              <thead className="border-b border-border bg-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Comparison
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Verdict
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Severity counts
                  </th>
                  <th scope="col" className="hidden px-4 py-3 font-semibold md:table-cell">
                    Engine
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    <span className="sr-only">Report</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => {
                  const complete = item.status === "completed";
                  return (
                    <tr key={item.id} className="transition-colors hover:bg-subtle">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-text">{item.apiName}</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted">
                          {item.oldVersionLabel}
                          <ArrowRight aria-hidden="true" size={11} />
                          <span className="sr-only">to</span>
                          {item.newVersionLabel}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {complete ? (
                          <VerdictBadge verdict={item.verdict} compact />
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-2 py-0.5 text-xs font-semibold text-muted capitalize ring-1 ring-border ring-inset">
                            {item.status === "pending" ? (
                              <Loader2 aria-hidden="true" size={12} className="animate-spin" />
                            ) : null}
                            {item.status}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <SeverityCounts summary={item.summary} complete={complete} />
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="font-mono text-xs">v{item.engineVersion}</span>
                          {isLegacyEngine(item.engineVersion) ? (
                            <span
                              title="Engine 1.0.0 did not record change evidence"
                              className="rounded bg-[#FFFAEB] px-1.5 py-px text-[10px] font-semibold text-risky ring-1 ring-risky/20"
                            >
                              Earlier
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-muted">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/comparisons/${item.id}`}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold whitespace-nowrap text-primary hover:bg-primary-soft"
                        >
                          Open report
                          <span className="sr-only">
                            {" "}
                            for {item.apiName}, {item.oldVersionLabel} to {item.newVersionLabel}
                          </span>
                          <ArrowRight aria-hidden="true" size={14} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageCount={totalPages}
            total={total}
            pageSize={PAGE_SIZE}
            noun="comparisons"
            onPage={(next) => writeParams({ page: next })}
          />
        </>
      )}
    </div>
  );
}

function SeverityCounts({ summary, complete }) {
  return (
    <ul className="flex items-center gap-1.5">
      {SEVERITY_ORDER.map((key) => {
        const value = complete ? (summary?.[key] ?? 0) : null;
        const Icon = SEVERITY_STYLES[key].icon;
        const zero = !value;
        return (
          <li
            key={key}
            title={`${SEVERITY_LABELS[key]}: ${value ?? "-"}`}
            className={`inline-flex min-w-[2.75rem] items-center justify-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${
              zero ? "bg-surface text-faint ring-border" : SEVERITY_STYLES[key].className
            }`}
          >
            <Icon aria-hidden="true" size={12} />
            <span className="sr-only">{SEVERITY_LABELS[key]}: </span>
            {value ?? "-"}
          </li>
        );
      })}
    </ul>
  );
}
