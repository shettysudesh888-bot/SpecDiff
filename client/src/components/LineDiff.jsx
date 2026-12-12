import { lineDiff, numberLines } from "../lib/lineDiff.js";
import { JsonText } from "./JsonBlock.jsx";

const ROW = {
  added: "bg-[#ECFDF3] text-[#05603A]",
  removed: "bg-[#FEF3F2] text-[#912018]",
  same: "text-text",
};
const MARK = { added: "+", removed: "−", same: " " };

/** Unified line diff with old and new line numbers. Additions and removals are marked in text too. */
export default function LineDiff({ before, after }) {
  const lines = lineDiff(before, after);
  if (!lines) return <p className="text-xs text-muted">Diff not shown for large definitions.</p>;
  const added = lines.filter((line) => line.kind === "added").length;
  const removed = lines.filter((line) => line.kind === "removed").length;
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-xs font-semibold text-text">Changes</p>
        <p className="font-mono text-[11px]">
          <span className="text-[#05603A]">+{added}</span>{" "}
          <span className="text-[#912018]">−{removed}</span>
          <span className="sr-only">
            {" "}
            ({added} line(s) added, {removed} line(s) removed)
          </span>
        </p>
      </div>
      <div
        aria-label="Line diff"
        tabIndex={0}
        role="region"
        className="max-h-72 overflow-auto rounded-lg border border-border bg-surface font-mono text-xs leading-5"
      >
        <table className="w-full border-collapse">
          <tbody>
            {numberLines(lines).map((line, index) => {
              return (
                <tr key={`${index}-${line.kind}`} className={ROW[line.kind]}>
                  <td className="w-8 border-r border-border/70 px-1.5 text-right text-faint select-none">
                    {line.oldNumber}
                  </td>
                  <td className="w-8 border-r border-border/70 px-1.5 text-right text-faint select-none">
                    {line.newNumber}
                  </td>
                  <td className="w-5 pl-2 font-semibold select-none">
                    <span aria-hidden="true">{MARK[line.kind]}</span>
                    {line.kind !== "same" ? (
                      <span className="sr-only">{line.kind === "added" ? "Added" : "Removed"}</span>
                    ) : null}
                  </td>
                  <td className="pr-3 whitespace-pre">
                    {line.kind === "same" ? <JsonText text={line.text || " "} /> : line.text || " "}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
