import { ChevronLeft, ChevronRight } from "lucide-react";
import { btnSecondary } from "../lib/ui.js";

/** Previous and Next with a range summary. Page numbers are 1-based. */
export default function Pagination({ page, pageCount, total, pageSize, onPage, noun = "results" }) {
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 text-sm sm:flex-row"
    >
      <p className="text-muted">
        <span className="font-medium text-text tabular-nums">
          {first}–{last}
        </span>{" "}
        of <span className="font-medium text-text tabular-nums">{total}</span> {noun}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className={btnSecondary}
        >
          <ChevronLeft aria-hidden="true" size={16} />
          Previous
        </button>
        <span className="px-2 text-muted tabular-nums">
          Page {page} of {pageCount}
        </span>
        <button
          type="button"
          disabled={page >= pageCount}
          onClick={() => onPage(page + 1)}
          className={btnSecondary}
        >
          Next
          <ChevronRight aria-hidden="true" size={16} />
        </button>
      </div>
    </nav>
  );
}
