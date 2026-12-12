import { ChevronRight } from "lucide-react";
import MethodBadge from "./MethodBadge.jsx";
import SeverityBadge from "./SeverityBadge.jsx";

/**
 * Change list with semantic table markup. The first cell of each row is the button that opens the
 * detail panel, as the blueprint requires for keyboard users. Clicking anywhere on the row does
 * the same for pointer users. Arrow keys move between rows.
 */
export default function ChangeTable({ items, selectedId, onSelect, compact = false }) {
  const ruleCell = compact ? "hidden" : "hidden md:table-cell";
  return (
    <div className="relative overflow-x-auto rounded-xl border border-border bg-surface shadow-card">
      <table className="min-w-full text-left text-sm">
        <caption className="sr-only">Comparison changes</caption>
        <thead className="border-b border-border bg-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">
              Severity
            </th>
            <th scope="col" className={`${ruleCell} px-4 py-3 font-semibold`}>
              Rule
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Method
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Path
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Message
            </th>
            <th scope="col" className="w-8 px-2 py-3">
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((change) => {
            const selected = selectedId === change.id;
            return (
              <tr
                key={change.id}
                aria-selected={selected}
                onClick={(event) => {
                  if (event.target.closest("button")) return;
                  onSelect(change);
                }}
                className={`group cursor-pointer transition-colors ${
                  selected ? "bg-primary-soft/70" : "hover:bg-subtle"
                }`}
              >
                <td
                  className={`px-4 py-3 ${selected ? "shadow-[inset_3px_0_0_var(--color-primary)]" : ""}`}
                >
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Show details for ${change.ruleId}: ${change.message}`}
                    onClick={() => onSelect(change)}
                    onKeyDown={(event) => {
                      if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
                      const buttons = [
                        ...event.currentTarget.closest("tbody").querySelectorAll("button"),
                      ];
                      const index = buttons.indexOf(event.currentTarget);
                      const target = buttons[index + (event.key === "ArrowDown" ? 1 : -1)];
                      if (target) {
                        event.preventDefault();
                        target.focus();
                      }
                    }}
                    className="rounded-full text-left"
                  >
                    <SeverityBadge severity={change.severity} />
                  </button>
                </td>
                <td
                  className={`${ruleCell} px-4 py-3 font-mono text-xs whitespace-nowrap text-muted`}
                >
                  {change.ruleId}
                </td>
                <td className="px-4 py-3">
                  <MethodBadge method={change.method} />
                </td>
                <td
                  title={change.path}
                  className="max-w-36 truncate px-4 py-3 font-mono sm:max-w-56 text-xs"
                >
                  {change.path}
                </td>
                <td title={change.message} className="min-w-56 px-4 py-3 text-text">
                  <span className="line-clamp-2">{change.message}</span>
                </td>
                <td className="px-2 py-3 text-faint">
                  <ChevronRight
                    aria-hidden="true"
                    size={16}
                    className={`transition-transform group-hover:translate-x-0.5 ${selected ? "text-primary" : ""}`}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
