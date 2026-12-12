import { History, Lightbulb, Link2, ScissorsLineDashed, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isLegacyEngine } from "../lib/format.js";
import { prettyJson } from "../lib/jsonHighlight.js";
import CopyButton from "./CopyButton.jsx";
import { JsonText } from "./JsonBlock.jsx";
import LineDiff from "./LineDiff.jsx";
import MethodBadge from "./MethodBadge.jsx";
import SeverityBadge from "./SeverityBadge.jsx";

function useIsDesktop() {
  const query = "(min-width: 1024px)";
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : true,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mql = window.matchMedia(query);
    const onChange = (event) => setIsDesktop(event.matches);
    mql.addEventListener?.("change", onChange);
    return () => mql.removeEventListener?.("change", onChange);
  }, []);
  return isDesktop;
}

/**
 * Evidence inspector for one change. On phones/tablets (< 1024 px) it opens as a modal dialog with
 * focus trapping and background scroll lock. On desktop (>= 1024 px) it sits beside the table so
 * keyboard users can move freely between the table, filters, and inspector.
 */
export default function DetailPanel({ change, onClose, engineVersion }) {
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const isDesktop = useIsDesktop();
  const isModal = Boolean(change) && !isDesktop;
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!change) return undefined;
    const previous = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    if (isModal) {
      document.body.style.overflow = "hidden";
      closeRef.current?.focus();
    }
    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (!isModal || event.key !== "Tab") return;
      const elements = [
        ...(panelRef.current?.querySelectorAll(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
        ) ?? []),
      ];
      if (!elements.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (isModal) {
        document.body.style.overflow = previousOverflow;
        previous?.focus?.();
      }
    };
  }, [change, isModal]);
  if (!change) {
    return null;
  }
  const oldEvidence = change.evidence?.old;
  const newEvidence = change.evidence?.new;
  const hasEvidence = Boolean(change.evidence);
  const showDiff =
    oldEvidence?.state === "present" &&
    newEvidence?.state === "present" &&
    !oldEvidence.truncated &&
    !newEvidence.truncated;
  const legacy = !hasEvidence && isLegacyEngine(engineVersion);

  return (
    <aside
      ref={panelRef}
      role={isModal ? "dialog" : undefined}
      aria-modal={isModal ? "true" : undefined}
      aria-labelledby="detail-title"
      className="fixed inset-0 z-40 flex min-w-0 animate-fade-in flex-col overflow-y-auto bg-surface lg:sticky lg:inset-auto lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:rounded-xl lg:border lg:border-border lg:shadow-raised"
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-surface/95 px-5 py-4 backdrop-blur">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={change.severity} />
            {change.category ? (
              <span className="rounded-md bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-muted ring-1 ring-border ring-inset">
                {change.category}
              </span>
            ) : null}
          </div>
          <h2 id="detail-title" className="font-mono text-base font-semibold">
            {change.ruleId}
          </h2>
          {change.ruleTitle ? <p className="text-sm font-medium">{change.ruleTitle}</p> : null}
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close detail panel"
          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-text"
        >
          <X aria-hidden="true" size={18} />
        </button>
      </div>

      <div className="flex flex-col gap-5 px-5 py-5">
        <dl className="grid gap-4 text-sm">
          <div>
            <dt className="mb-1 text-xs font-medium text-muted">Location</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-2">
              {change.method ? <MethodBadge method={change.method} /> : null}
              <span className="font-mono text-xs break-all">{change.path}</span>
            </dd>
            {change.location ? (
              <dd className="mt-1.5 flex items-center gap-1.5 text-xs text-faint">
                <Link2 aria-hidden="true" size={12} className="shrink-0" />
                <code className="break-all">{change.location}</code>
              </dd>
            ) : null}
          </div>
          <div>
            <dt className="mb-1 text-xs font-medium text-muted">Change</dt>
            <dd className="text-text">{change.message}</dd>
          </div>
        </dl>

        {change.suggestion ? (
          <section
            aria-labelledby="migration-title"
            className="rounded-lg border border-[#C7D2FE] bg-primary-soft/60 p-3.5"
          >
            <h3
              id="migration-title"
              className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary"
            >
              <Lightbulb aria-hidden="true" size={14} />
              Migration recommendation
            </h3>
            <p className="text-sm text-text">{change.suggestion}</p>
          </section>
        ) : null}

        <section aria-labelledby="evidence-title" className="flex flex-col gap-4">
          <h3
            id="evidence-title"
            className="text-xs font-semibold tracking-wider text-muted uppercase"
          >
            Evidence
          </h3>
          {legacy ? (
            <p className="flex gap-2 rounded-lg border border-border bg-subtle p-3 text-xs text-muted">
              <History aria-hidden="true" size={14} className="mt-0.5 shrink-0" />
              Engine {engineVersion} did not record evidence for this change. The values below are
              the summary values stored with the report.
            </p>
          ) : null}
          <Snippet title="Before" value={change.oldValue} evidence={oldEvidence} tone="old" />
          <Snippet title="After" value={change.newValue} evidence={newEvidence} tone="new" />
          {showDiff ? <LineDiff before={oldEvidence.text} after={newEvidence.text} /> : null}
          <p className="text-xs text-muted">
            Values are normalised JSON because YAML is parsed before comparison.
          </p>
        </section>
      </div>
    </aside>
  );
}

const STATE_LABELS = {
  present: "Present",
  absent: "Absent in this version",
  null: "Null",
  unavailable: "Evidence not recorded",
};

function truncationNotice(evidence) {
  if (!evidence?.truncated) return "";
  if (evidence.reason === "node") return "Evidence was truncated at the node limit.";
  if (evidence.reason === "depth") return "Evidence was truncated at the depth limit.";
  if (evidence.reason === "comparison-budget")
    return "Evidence was truncated at the comparison budget.";
  if (evidence.lengthCapped) return "Showing the first 8,000 characters of more than 1,000,000.";
  if (evidence.originalLength != null)
    return `Showing the first 8,000 of ${evidence.originalLength} characters.`;
  return "Evidence was truncated.";
}

function Snippet({ title, value, evidence, tone }) {
  const placeholder = evidence && (evidence.state === "absent" || evidence.state === "unavailable");
  let display = evidence
    ? placeholder
      ? STATE_LABELS[evidence.state]
      : evidence.text
    : value || "(absent)";
  let reference = null;
  if (evidence?.state === "present" && !evidence.truncated) {
    const pretty = prettyJson(evidence.text);
    if (pretty.ok) {
      display = pretty.text;
      if (pretty.parsed && typeof pretty.parsed.$ref === "string") reference = pretty.parsed.$ref;
    }
  }
  // Text shown without a recorded state (engine 1.0.0) is kept exactly as stored.
  const notice = truncationNotice(evidence);
  const muted = placeholder || (!evidence && !value);
  const accent = tone === "old" ? "before:bg-[#F04438]" : "before:bg-[#12B76A]";
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-semibold text-text">
          <span
            aria-hidden="true"
            className={`relative h-3 w-1 rounded-full before:absolute before:inset-0 before:rounded-full ${accent}`}
          />
          {title}
          {evidence ? (
            <span className="font-normal text-muted">· {STATE_LABELS[evidence.state]}</span>
          ) : null}
        </p>
        {evidence?.state === "present" || evidence?.state === "null" ? (
          <CopyButton text={evidence.text ?? "null"} label={`Copy ${title} value`} />
        ) : null}
      </div>
      <pre
        tabIndex={0}
        aria-label={`${title} value`}
        className={`max-h-56 overflow-auto rounded-lg border border-border p-3 font-mono text-xs leading-5 whitespace-pre ${
          muted ? "bg-subtle text-faint italic" : "bg-[#FBFCFE] text-text"
        }`}
      >
        {muted ? display : <JsonText text={display} />}
      </pre>
      {notice ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-risky">
          <ScissorsLineDashed aria-hidden="true" size={12} />
          {notice}
        </p>
      ) : null}
      {reference ? (
        <p className="mt-1.5 text-xs text-muted">
          Reference: <code className="font-mono">{reference}</code> (not expanded)
        </p>
      ) : null}
      {evidence?.state === "unavailable" && evidence.reason ? (
        <p className="mt-1.5 text-xs text-muted">{evidence.reason}</p>
      ) : null}
    </div>
  );
}
