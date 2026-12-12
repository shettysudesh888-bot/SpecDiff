/** HTTP method label. Colours follow the pairs checked in scripts/contrast.js. */
const STYLES = {
  GET: "bg-[#EFF6FF] text-[#1D4ED8] ring-[#1D4ED8]/15",
  POST: "bg-[#ECFDF3] text-[#067647] ring-[#067647]/15",
  PUT: "bg-[#FFFAEB] text-[#B54708] ring-[#B54708]/15",
  PATCH: "bg-[#F4F3FF] text-[#6927DA] ring-[#6927DA]/15",
  DELETE: "bg-[#FEF3F2] text-[#B42318] ring-[#B42318]/15",
};
const FALLBACK = "bg-[#F2F4F7] text-[#475467] ring-[#475467]/15";

export default function MethodBadge({ method }) {
  if (!method) {
    return <span className="text-xs text-faint">—</span>;
  }
  const value = method.toUpperCase();
  return (
    <span
      className={`inline-flex min-w-[3.25rem] justify-center rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide ring-1 ring-inset ${STYLES[value] ?? FALLBACK}`}
    >
      {value}
    </span>
  );
}
