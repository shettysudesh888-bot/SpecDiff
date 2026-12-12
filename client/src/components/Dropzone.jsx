import { useEffect, useId, useRef, useState } from "react";
import { CircleAlert, CircleCheck, FileCode2, RefreshCw, UploadCloud, X } from "lucide-react";
import { formatBytes, formatFormat } from "../lib/format.js";
import { btnGhost, btnSecondary } from "../lib/ui.js";

/**
 * Drag-and-drop file zone with a keyboard-accessible button. The parent owns the file and any
 * error message; this component only reports the user's choices. Dropping a file on a selected
 * file replaces it.
 */
export default function Dropzone({ label, file, error, onFile, onClear, disabled }) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const inputRef = useRef(null);
  const chooseRef = useRef(null);
  const replaceRef = useRef(null);
  const restoreFocus = useRef(false);
  const focusReplaceOnSelect = useRef(false);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!file && restoreFocus.current) {
      restoreFocus.current = false;
      chooseRef.current?.focus();
    } else if (file && focusReplaceOnSelect.current) {
      focusReplaceOnSelect.current = false;
      replaceRef.current?.focus();
    }
  }, [file]);

  const dragHandlers = {
    onDragOver(event) {
      event.preventDefault();
      if (!disabled) setDragging(true);
    },
    onDragLeave(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
    },
    onDrop(event) {
      event.preventDefault();
      setDragging(false);
      if (disabled) return;
      const [dropped] = event.dataTransfer.files;
      if (dropped) onFile(dropped);
    },
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      {file ? (
        <div
          {...dragHandlers}
          className={`flex flex-col gap-3 rounded-xl border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
            dragging
              ? "border-primary bg-primary-soft"
              : error
                ? "border-breaking/40 bg-[#FEF3F2]/60"
                : "border-border bg-subtle"
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                error ? "bg-[#FEE4E2] text-breaking" : "bg-primary-soft text-primary"
              }`}
            >
              <FileCode2 aria-hidden="true" size={20} />
            </span>
            <div className="min-w-0">
              <p title={file.name} className="truncate text-sm font-semibold">
                {file.name}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                <span className="rounded bg-surface px-1.5 py-px font-mono text-[11px] font-semibold text-text ring-1 ring-border">
                  {formatFormat(file)}
                </span>
                <span className="tabular-nums">{formatBytes(file.size)}</span>
              </p>
              {!error ? (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-safe">
                  <CircleCheck aria-hidden="true" size={12} />
                  Checked in browser: size and extension OK
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              ref={replaceRef}
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className={btnGhost}
            >
              <RefreshCw aria-hidden="true" size={14} />
              Replace
            </button>
            <button
              type="button"
              onClick={() => {
                restoreFocus.current = true;
                onClear();
              }}
              disabled={disabled}
              className={`${btnGhost} hover:text-breaking`}
              aria-label={`Remove ${file.name}`}
            >
              <X aria-hidden="true" size={16} />
            </button>
          </div>
        </div>
      ) : (
        <div
          {...dragHandlers}
          className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
            dragging
              ? "border-primary bg-primary-soft"
              : error
                ? "border-breaking/40 bg-[#FEF3F2]/40"
                : "border-border-strong bg-subtle hover:border-primary/50"
          } ${disabled ? "opacity-60" : ""}`}
        >
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-full ${
              dragging ? "bg-primary text-white" : "bg-surface text-primary ring-1 ring-border"
            }`}
          >
            <UploadCloud aria-hidden="true" size={20} />
          </span>
          <div>
            <p className="text-sm font-medium text-text">
              {dragging ? "Release to add the file" : "Drag and drop your contract here"}
            </p>
            <p id={hintId} className="mt-0.5 text-xs text-muted">
              OpenAPI 3.0 · .json, .yaml or .yml · up to 1 MB
            </p>
          </div>
          <button
            ref={chooseRef}
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            aria-describedby={error ? `${errorId} ${hintId}` : hintId}
            className={btnSecondary}
          >
            Choose file
          </button>
        </div>
      )}
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept=".json,.yaml,.yml,application/json,application/x-yaml,text/yaml"
        className="sr-only"
        aria-label={`${label} file`}
        tabIndex={-1}
        disabled={disabled}
        onChange={(event) => {
          const [chosen] = event.target.files;
          if (chosen) {
            focusReplaceOnSelect.current = true;
            onFile(chosen);
          }
          event.target.value = "";
        }}
      />
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-breaking"
        >
          <CircleAlert aria-hidden="true" size={14} />
          {error}
        </p>
      ) : null}
    </div>
  );
}
