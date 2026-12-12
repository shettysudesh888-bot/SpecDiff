import { CircleCheck, CircleHelp, OctagonAlert, TriangleAlert } from "lucide-react";

/** Each severity has an icon and a word. Colour is never the only signal (blueprint, section 7). */
export const SEVERITY_STYLES = {
  breaking: {
    icon: OctagonAlert,
    className: "text-breaking bg-[#FEF3F2] ring-breaking/20",
    fill: "bg-chart-breaking",
  },
  risky: {
    icon: TriangleAlert,
    className: "text-risky bg-[#FFFAEB] ring-risky/20",
    fill: "bg-chart-risky",
  },
  unanalysed: {
    icon: CircleHelp,
    className: "text-unanalysed bg-[#F2F4F7] ring-unanalysed/20",
    fill: "bg-chart-unanalysed",
  },
  safe: {
    icon: CircleCheck,
    className: "text-safe bg-[#ECFDF3] ring-safe/20",
    fill: "bg-chart-safe",
  },
};
