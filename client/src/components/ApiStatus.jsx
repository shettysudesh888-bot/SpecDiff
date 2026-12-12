import { useQuery } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";
import { getHealth } from "../api/endpoints.js";

const REFRESH_INTERVAL_MS = 30000;

/**
 * Live connection indicator backed by GET /api/health. It shows only what the API reports: it is
 * "connected" when the health check answers with status "ok", and "unavailable" otherwise.
 */
export default function ApiStatus() {
  const { data, isPending, isError, isFetching, refetch, dataUpdatedAt, errorUpdatedAt } = useQuery(
    {
      queryKey: ["health"],
      queryFn: ({ signal }) => getHealth({ signal }),
      refetchInterval: REFRESH_INTERVAL_MS,
    },
  );

  let state = "checking";
  if (!isPending && (isError || data?.status !== "ok")) {
    state = "down";
  } else if (data?.status === "ok") {
    state = "up";
  }

  const label = { checking: "Checking", down: "API unavailable", up: "API connected" }[state];
  const dot = { checking: "bg-faint", down: "bg-breaking", up: "bg-safe" }[state];
  const ring = {
    checking: "border-border bg-surface text-muted",
    down: "border-breaking/25 bg-[#FEF3F2] text-[#912018]",
    up: "border-safe/20 bg-[#ECFDF3] text-[#05603A]",
  }[state];
  const checkedAt = Math.max(dataUpdatedAt || 0, errorUpdatedAt || 0);
  const details = [
    data?.database ? `Database: ${data.database}` : null,
    checkedAt ? `Last checked ${new Date(checkedAt).toLocaleTimeString("en-GB")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex items-center gap-2">
      <div
        role="status"
        aria-live="polite"
        title={details || undefined}
        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${ring}`}
      >
        <span className="relative flex h-2 w-2" aria-hidden="true">
          {state === "up" ? (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-safe opacity-40 [animation-iteration-count:3]" />
          ) : null}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${dot}`} />
        </span>
        <span>{label}</span>
        {details ? <span className="sr-only">. {details}</span> : null}
      </div>
      {state === "down" ? (
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary hover:bg-primary-soft disabled:opacity-50"
        >
          <RotateCw aria-hidden="true" size={12} className={isFetching ? "animate-spin" : ""} />
          Retry
        </button>
      ) : null}
    </div>
  );
}
