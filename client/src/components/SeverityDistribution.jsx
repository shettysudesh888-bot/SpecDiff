import { SEVERITY_LABELS, SEVERITY_ORDER } from "../lib/format.js";
import { SEVERITY_STYLES } from "../lib/severityStyles.js";

/**
 * Part-to-whole bar for the four severities, from the stored summary. Segments are separated by a
 * 2 px surface gap, and the legend repeats each value as text with its icon, so colour is never the
 * only signal.
 */
export default function SeverityDistribution({ summary }) {
  const total = SEVERITY_ORDER.reduce((sum, key) => sum + (summary[key] ?? 0), 0);
  const percent = (value) => (total ? Math.round((value / total) * 1000) / 10 : 0);
  return (
    <section
      aria-labelledby="distribution-title"
      className="rounded-xl border border-border bg-surface p-5 shadow-card"
    >
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="distribution-title" className="text-sm font-semibold">
          Severity distribution
        </h2>
        <span className="text-xs text-muted tabular-nums">
          {total} change{total === 1 ? "" : "s"}
        </span>
      </div>
      {total === 0 ? (
        <div
          className="h-3 rounded-full bg-subtle ring-1 ring-border ring-inset"
          aria-hidden="true"
        />
      ) : (
        <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
          {SEVERITY_ORDER.map((key) =>
            summary[key] ? (
              <div
                key={key}
                title={`${SEVERITY_LABELS[key]}: ${summary[key]} (${percent(summary[key])}%)`}
                className={`severity-segment h-full min-w-[4px] first:rounded-l-full last:rounded-r-full ${SEVERITY_STYLES[key].fill}`}
                style={{ flexGrow: summary[key], flexBasis: 0 }}
              />
            ) : null,
          )}
        </div>
      )}
      <ul className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
        {SEVERITY_ORDER.map((key) => {
          const Icon = SEVERITY_STYLES[key].icon;
          const value = summary[key] ?? 0;
          return (
            <li key={key} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 shrink-0 rounded-sm ${SEVERITY_STYLES[key].fill}`}
              />
              <Icon aria-hidden="true" size={13} className="shrink-0 text-muted" />
              <span className="text-muted">{SEVERITY_LABELS[key]}</span>
              <span className="ml-auto font-semibold tabular-nums">{value}</span>
              <span className="w-12 text-right text-xs text-faint tabular-nums">
                {percent(value)}%
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
