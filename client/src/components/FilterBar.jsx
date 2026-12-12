import { FilterX, Search, SlidersHorizontal } from "lucide-react";
import { HTTP_METHODS, SEVERITY_ORDER, SEVERITY_LABELS } from "../lib/format.js";
import { btnSecondary, fieldLabel, inputBase } from "../lib/ui.js";
import { SEVERITY_STYLES } from "../lib/severityStyles.js";

export default function FilterBar({
  severities,
  onToggleSeverity,
  method,
  onMethodChange,
  path,
  onPathChange,
  search,
  onSearchChange,
  onClear,
}) {
  const active = severities.length > 0 || method || path || search;
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-card">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <label className={`flex min-w-0 flex-[2] flex-col gap-1.5 ${fieldLabel}`}>
          Search messages and paths
          <span className="relative">
            <Search
              aria-hidden="true"
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint"
            />
            <input
              type="search"
              value={search}
              maxLength={200}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="For example, enum"
              className={`${inputBase} pl-9`}
            />
          </span>
        </label>

        <label className={`flex min-w-0 flex-1 flex-col gap-1.5 ${fieldLabel}`}>
          Path prefix
          <input
            type="text"
            value={path}
            maxLength={500}
            onChange={(event) => onPathChange(event.target.value)}
            placeholder="/orders"
            className={`${inputBase} font-mono`}
          />
        </label>

        <label className={`flex flex-col gap-1.5 lg:w-40 ${fieldLabel}`}>
          Method
          <select
            value={method ?? ""}
            onChange={(event) => onMethodChange?.(event.target.value)}
            className={inputBase}
          >
            <option value="">All methods</option>
            {HTTP_METHODS.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">Severity</legend>
          <span
            aria-hidden="true"
            className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted"
          >
            <SlidersHorizontal size={13} />
            Severity
          </span>
          {SEVERITY_ORDER.map((severity) => {
            const pressed = severities.includes(severity);
            const Icon = SEVERITY_STYLES[severity].icon;
            return (
              <button
                key={severity}
                type="button"
                aria-pressed={pressed}
                onClick={() => onToggleSeverity(severity)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  pressed
                    ? "border-primary bg-primary text-white"
                    : "border-border bg-surface text-muted hover:border-border-strong hover:text-text"
                }`}
              >
                <Icon aria-hidden="true" size={13} />
                {SEVERITY_LABELS[severity]}
              </button>
            );
          })}
        </fieldset>

        <button
          type="button"
          onClick={onClear}
          disabled={!active}
          className={`${btnSecondary} self-start sm:self-auto`}
        >
          <FilterX aria-hidden="true" size={15} />
          Clear filters
        </button>
      </div>
    </div>
  );
}
