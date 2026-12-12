import { Layers } from "lucide-react";
import { SEVERITY_ORDER, SEVERITY_LABELS } from "../lib/format.js";
import SeverityBadge from "./SeverityBadge.jsx";
import { SEVERITY_STYLES } from "../lib/severityStyles.js";

/** Total plus four counts. Each severity card is a button that toggles the matching filter. */
export default function SummaryCards({ summary, selected, onToggle }) {
  const total = SEVERITY_ORDER.reduce((sum, severity) => sum + (summary[severity] ?? 0), 0);
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      <div className="col-span-2 flex flex-col justify-between gap-3 rounded-xl border border-navy-line bg-navy p-4 text-white shadow-card md:col-span-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-text">
          <Layers aria-hidden="true" size={14} />
          Total
        </span>
        <span className="text-3xl font-semibold tracking-tight tabular-nums">{total}</span>
        <span className="text-xs text-navy-text">changes detected</span>
      </div>
      {SEVERITY_ORDER.map((severity) => {
        const pressed = selected.includes(severity);
        const count = summary[severity] ?? 0;
        const share = total ? Math.round((count / total) * 100) : 0;
        return (
          <button
            key={severity}
            type="button"
            aria-pressed={pressed}
            onClick={() => onToggle(severity)}
            className={`group relative flex flex-col items-start gap-3 overflow-hidden rounded-xl border bg-surface p-4 text-left shadow-card transition-all hover:-translate-y-px hover:shadow-raised ${
              pressed ? "border-primary ring-2 ring-primary/30" : "border-border"
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute inset-x-0 top-0 h-[3px] ${SEVERITY_STYLES[severity].fill} ${count ? "" : "opacity-30"}`}
            />
            <SeverityBadge severity={severity} />
            <span
              className={`text-3xl font-semibold tracking-tight tabular-nums ${count ? "text-text" : "text-faint"}`}
            >
              {count}
            </span>
            <span className="text-xs text-muted">
              {share}% of total{pressed ? " · filtered" : ""}
            </span>
            <span className="sr-only">{SEVERITY_LABELS[severity]} changes</span>
          </button>
        );
      })}
    </div>
  );
}
