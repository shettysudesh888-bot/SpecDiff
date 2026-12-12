import { AlertTriangle, Info, Loader2 } from "lucide-react";

export function LoadingState({ label }) {
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted"
    >
      <Loader2 aria-hidden="true" size={22} className="animate-spin text-primary" />
      {label}
    </div>
  );
}

/** Placeholder rows shown while a table loads. Hidden from assistive technology. */
export function SkeletonRows({ rows = 5, label }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
      <span role="status" className="sr-only">
        {label}
      </span>
      <div aria-hidden="true" className="flex flex-col gap-3">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center gap-4">
            <div className="h-5 w-20 animate-pulse rounded-full bg-border/70" />
            <div className="h-4 flex-1 animate-pulse rounded bg-border/60" />
            <div className="hidden h-4 w-24 animate-pulse rounded bg-border/50 sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({ title, message, action, icon: Icon }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
      {Icon ? (
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Icon aria-hidden="true" size={20} />
        </span>
      ) : null}
      <p className="font-semibold">{title}</p>
      <p className="max-w-md text-sm text-muted">{message}</p>
      {action}
    </div>
  );
}

export function Banner({ tone, title, message, action }) {
  const isError = tone === "error";
  const Icon = isError ? AlertTriangle : Info;
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`flex gap-3 rounded-xl border p-4 text-sm ${
        isError
          ? "border-breaking/25 bg-[#FEF3F2] text-[#912018]"
          : "border-[#C7D2FE] bg-primary-soft/60 text-muted"
      }`}
    >
      <Icon
        aria-hidden="true"
        size={18}
        className={`mt-0.5 shrink-0 ${isError ? "text-breaking" : "text-primary"}`}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold text-text">{title}</p>
        {message ? <p className="break-words">{message}</p> : null}
        {action ?? null}
      </div>
    </div>
  );
}
