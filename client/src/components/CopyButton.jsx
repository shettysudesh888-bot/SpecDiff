import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { btnGhost } from "../lib/ui.js";

/** Copies text to the clipboard and confirms the result in words for screen readers. */
export default function CopyButton({ text, label }) {
  const [state, setState] = useState("idle");
  useEffect(() => {
    if (state === "idle") return undefined;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <button type="button" onClick={copy} className={btnGhost} aria-label={label}>
      {state === "copied" ? (
        <Check aria-hidden="true" size={14} className="text-safe" />
      ) : (
        <Copy aria-hidden="true" size={14} />
      )}
      <span className="text-xs" aria-live="polite">
        {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : "Copy"}
      </span>
    </button>
  );
}
