import { SEVERITY_LABELS } from "../lib/format.js";
import { SEVERITY_STYLES } from "../lib/severityStyles.js";

export default function SeverityBadge({ severity, size = "sm" }) {
  const style = SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.unanalysed;
  const Icon = style.icon;
  const sizing = size === "md" ? "px-2.5 py-1 text-sm" : "px-2 py-0.5 text-xs";
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ring-1 ring-inset ${sizing} ${style.className}`}
    >
      <Icon aria-hidden="true" size={size === "md" ? 15 : 13} strokeWidth={2.25} />
      {SEVERITY_LABELS[severity] ?? severity}
    </span>
  );
}
