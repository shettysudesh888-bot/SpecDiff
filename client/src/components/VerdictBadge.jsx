import { CircleCheck, CircleHelp, Equal, OctagonAlert, TriangleAlert } from "lucide-react";

const VERDICT_STYLES = {
  Identical: { tone: "bg-[#ECFDF3] text-safe ring-safe/20", icon: Equal },
  Compatible: { tone: "bg-[#ECFDF3] text-safe ring-safe/20", icon: CircleCheck },
  "Compatible with risks": { tone: "bg-[#FFFAEB] text-risky ring-risky/20", icon: TriangleAlert },
  "Needs review": { tone: "bg-[#F2F4F7] text-unanalysed ring-unanalysed/20", icon: CircleHelp },
  Breaking: { tone: "bg-[#FEF3F2] text-breaking ring-breaking/20", icon: OctagonAlert },
};

export default function VerdictBadge({ verdict, compact = false }) {
  if (!verdict) {
    return null;
  }
  const style = VERDICT_STYLES[verdict] ?? {
    tone: "bg-[#F2F4F7] text-muted ring-border",
    icon: CircleHelp,
  };
  const Icon = style.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ring-1 ring-inset ${
        compact ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      } ${style.tone}`}
    >
      <Icon aria-hidden="true" size={compact ? 13 : 15} strokeWidth={2.25} />
      {compact ? verdict : `Verdict: ${verdict}`}
    </span>
  );
}
