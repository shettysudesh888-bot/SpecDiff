import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CircleCheck,
  Equal,
  GitCompareArrows,
  Info,
  Loader2,
  OctagonAlert,
  Play,
  TriangleAlert,
} from "lucide-react";
import { createComparison, fetchSampleText, listSamples, uploadSpec } from "../api/endpoints.js";
import Dropzone from "../components/Dropzone.jsx";
import { Banner } from "../components/States.jsx";
import {
  canCompare,
  validateApiName,
  validateFile,
  validateVersionLabel,
} from "../lib/validation.js";
import { btnPrimary, card, inputBase } from "../lib/ui.js";

const EMPTY_SLOT = {
  file: null,
  apiName: "",
  versionLabel: "",
  fileError: null,
  apiNameTouched: false,
  versionTouched: false,
  error: null,
};

function formatApiErrorMessage(error) {
  const base = error?.message ?? "The comparison could not be started.";
  const details = Array.isArray(error?.details)
    ? error.details
        .filter((item) => typeof item === "string" && item.trim().length > 0)
        .slice(0, 5)
        .map((item) => (item.length > 200 ? `${item.slice(0, 200)}…` : item))
    : [];
  return details.length > 0 ? `${base} (${details.join("; ")})` : base;
}
const SCENARIOS = [
  {
    name: "Breaking",
    next: "orders-v2-breaking",
    detail: "Explore changes that require a migration.",
    icon: OctagonAlert,
    tone: "bg-[#FEF3F2] text-breaking",
  },
  {
    name: "Risky",
    next: "orders-v2-risky",
    detail: "Review changes that may affect consumers.",
    icon: TriangleAlert,
    tone: "bg-[#FFFAEB] text-risky",
  },
  {
    name: "Safe",
    next: "orders-v2-safe",
    detail: "Explore compatible contract changes.",
    icon: CircleCheck,
    tone: "bg-[#ECFDF3] text-safe",
  },
  {
    name: "Identical",
    next: "orders-v1",
    detail: "Compare the same contract with itself.",
    icon: Equal,
    tone: "bg-primary-soft text-primary",
  },
];

const STAGE_TEXT = {
  old: "Uploading old spec",
  new: "Uploading new spec",
  analyse: "Analysing contracts",
};

export default function ComparePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [oldSlot, setOldSlot] = useState({ ...EMPTY_SLOT, versionLabel: "v1" });
  const [newSlot, setNewSlot] = useState({ ...EMPTY_SLOT, versionLabel: "v2" });
  const [progress, setProgress] = useState(null);
  const [formError, setFormError] = useState(null);

  const samples = useQuery({
    queryKey: ["samples"],
    queryFn: ({ signal }) => listSamples({ signal }),
  });

  const ready = canCompare(oldSlot, newSlot);

  const submit = useMutation({
    mutationFn: async () => {
      setFormError(null);
      setProgress({ stage: "old", percent: 0 });
      const oldSpec = await uploadSpec({
        file: oldSlot.file,
        apiName: oldSlot.apiName,
        versionLabel: oldSlot.versionLabel.trim(),
        onProgress: (value) => setProgress({ stage: "old", percent: value }),
      });
      setProgress({ stage: "new", percent: 0 });
      const newSpec = await uploadSpec({
        file: newSlot.file,
        apiName: newSlot.apiName,
        versionLabel: newSlot.versionLabel.trim(),
        onProgress: (value) => setProgress({ stage: "new", percent: value }),
      });
      setProgress({ stage: "analyse", percent: null });
      return createComparison({
        oldSpecId: oldSpec.id,
        newSpecId: newSpec.id,
        oldVersionLabel: oldSlot.versionLabel.trim(),
        newVersionLabel: newSlot.versionLabel.trim(),
      });
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["comparisons"] });
      navigate(`/comparisons/${result.id}`);
    },
    onError: (error) => setFormError(formatApiErrorMessage(error)),
    onSettled: () => setProgress(null),
  });

  const sampleSubmit = useMutation({
    mutationFn: async (scenario) => {
      setFormError(null);
      const [oldText, newText] = await Promise.all([
        fetchSampleText("orders-v1"),
        fetchSampleText(scenario.next),
      ]);
      const oldFile = new File([oldText], "orders-v1.yaml", { type: "application/x-yaml" });
      const newFile = new File([newText], `${scenario.next}.yaml`, { type: "application/x-yaml" });
      const oldSpec = await uploadSpec({ file: oldFile, apiName: "orders", versionLabel: "v1" });
      const newSpec = await uploadSpec({ file: newFile, apiName: "orders", versionLabel: "v2" });
      return createComparison({
        oldSpecId: oldSpec.id,
        newSpecId: newSpec.id,
        oldVersionLabel: "v1",
        newVersionLabel: "v2",
      });
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["comparisons"] });
      navigate(`/comparisons/${result.id}`);
    },
    onError: (error) => setFormError(formatApiErrorMessage(error)),
  });

  function setFile(setSlot, file) {
    const fileError = validateFile(file);
    setSlot((current) => ({
      ...current,
      file,
      apiName:
        current.apiName || file.name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9._-]/g, "-"),
      versionLabel: current.versionLabel || (setSlot === setOldSlot ? "v1" : "v2"),
      fileError,
      error: fileError,
    }));
  }

  function updateField(setSlot, field, value) {
    const touchedKey = field === "apiName" ? "apiNameTouched" : "versionTouched";
    setSlot((current) => ({
      ...current,
      [field]: value,
      [touchedKey]: true,
    }));
  }

  const sampleNames = useMemo(() => samples.data?.items ?? [], [samples.data]);
  const busy = submit.isPending || sampleSubmit.isPending;
  const namesDiffer = oldSlot.apiName && newSlot.apiName && oldSlot.apiName !== newSlot.apiName;
  const activeStep = busy ? 2 : 1;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex max-w-2xl flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            New comparison
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
            Compare API contracts
          </h1>
          <p className="text-sm text-muted">
            Upload the old and new OpenAPI 3.0 files. SpecDiff reports breaking, risky and safe
            changes using fixed, deterministic rules. No data leaves your machine.
          </p>
        </div>
        <ol
          aria-label="Comparison steps"
          className="flex flex-wrap items-center gap-1.5 text-sm sm:gap-2"
        >
          {["Upload", "Analyse", "Review"].map((step, index) => {
            const number = index + 1;
            const state = number < activeStep ? "done" : number === activeStep ? "current" : "next";
            return (
              <li key={step} className="flex items-center gap-2">
                {index > 0 ? (
                  <span aria-hidden="true" className="h-px w-3 bg-border-strong sm:w-8" />
                ) : null}
                <span
                  aria-current={state === "current" ? "step" : undefined}
                  className={`inline-flex items-center gap-2 rounded-full py-1 pr-3 pl-1 font-medium ${
                    state === "current"
                      ? "bg-primary-soft text-primary"
                      : state === "done"
                        ? "text-safe"
                        : "text-muted"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      state === "current"
                        ? "bg-primary text-white"
                        : state === "done"
                          ? "bg-[#ECFDF3] text-safe"
                          : "bg-surface text-faint ring-1 ring-border"
                    }`}
                  >
                    {state === "done" ? <Check size={13} strokeWidth={3} /> : number}
                  </span>
                  {step}
                  <span className="sr-only">
                    {state === "current" ? " (current)" : state === "done" ? " (done)" : ""}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </header>

      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !submit.isPending) {
            submit.mutate();
          }
        }}
      >
        <div className="relative grid gap-5 md:grid-cols-2">
          <SpecSlot
            title="Baseline (old)"
            tag="Baseline"
            description="The contract your clients use today."
            slot={oldSlot}
            disabled={busy}
            onFile={(file) => setFile(setOldSlot, file)}
            onClear={() => setOldSlot({ ...EMPTY_SLOT, versionLabel: "v1" })}
            onApiName={(value) => updateField(setOldSlot, "apiName", value, validateApiName)}
            onVersion={(value) =>
              updateField(setOldSlot, "versionLabel", value, validateVersionLabel)
            }
            idPrefix="old"
          />
          <span
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 z-10 hidden h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface text-muted shadow-card md:flex"
          >
            <ArrowRight size={16} />
          </span>
          <SpecSlot
            title="Candidate (new)"
            tag="Candidate"
            description="The contract you intend to release."
            slot={newSlot}
            disabled={busy}
            onFile={(file) => setFile(setNewSlot, file)}
            onClear={() => setNewSlot({ ...EMPTY_SLOT, versionLabel: "v2" })}
            onApiName={(value) => updateField(setNewSlot, "apiName", value, validateApiName)}
            onVersion={(value) =>
              updateField(setNewSlot, "versionLabel", value, validateVersionLabel)
            }
            idPrefix="new"
          />
        </div>

        {namesDiffer ? (
          <p role="alert" className="text-sm font-medium text-breaking">
            Both versions must use the same API name.
          </p>
        ) : null}

        {formError ? (
          <Banner tone="error" title="The comparison could not be started." message={formError} />
        ) : null}

        <div
          className={`${card} flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5`}
        >
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="flex items-center gap-2 text-sm">
              {submit.isPending ? (
                <Loader2 aria-hidden="true" size={16} className="animate-spin text-primary" />
              ) : ready ? (
                <CircleCheck aria-hidden="true" size={16} className="text-safe" />
              ) : (
                <Info aria-hidden="true" size={16} className="text-faint" />
              )}
              <span className={ready || submit.isPending ? "font-medium" : "text-muted"}>
                {submit.isPending && progress
                  ? `${STAGE_TEXT[progress.stage]}${progress.percent === null ? "…" : `, ${progress.percent}%`}`
                  : !ready
                    ? oldSlot.file && newSlot.file
                      ? "Enter the same API name for both versions"
                      : "Add both files"
                    : "Ready to compare"}
              </span>
            </p>
            {submit.isPending && progress ? <ProgressBar progress={progress} /> : null}
          </div>

          <button type="submit" disabled={!ready || busy} className={`${btnPrimary} px-5 py-2.5`}>
            {submit.isPending ? (
              <>
                <Loader2 aria-hidden="true" size={16} className="animate-spin" />
                Comparing…
              </>
            ) : (
              <>
                <GitCompareArrows aria-hidden="true" size={16} />
                Compare specs
              </>
            )}
          </button>
        </div>
      </form>

      <section aria-labelledby="samples-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="samples-title" className="text-base font-semibold">
            Try a sample scenario
          </h2>
          <p className="text-sm text-muted">
            Each scenario uploads the built-in orders-v1 contract and a second version, then runs a
            real comparison.
          </p>
        </div>
        {sampleNames.length === 0 ? (
          <p className="text-sm text-muted">
            {samples.isError ? "Samples unavailable." : "Loading samples…"}
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SCENARIOS.map((scenario) => {
              const Icon = scenario.icon;
              const running =
                sampleSubmit.isPending && sampleSubmit.variables?.name === scenario.name;
              return (
                <article
                  key={scenario.name}
                  className={`${card} group flex flex-col gap-3 p-4 transition-shadow hover:shadow-raised`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${scenario.tone}`}
                  >
                    <Icon aria-hidden="true" size={18} />
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-semibold">{scenario.name}</h3>
                    <p className="text-sm text-muted">{scenario.detail}</p>
                  </div>
                  <p className="truncate font-mono text-[11px] text-faint">
                    orders-v1 → {scenario.next}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => sampleSubmit.mutate(scenario)}
                    className="mt-auto inline-flex items-center gap-1.5 self-start rounded-md text-sm font-semibold text-primary hover:text-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {running ? (
                      <Loader2 aria-hidden="true" size={14} className="animate-spin" />
                    ) : (
                      <Play aria-hidden="true" size={14} />
                    )}
                    Load and compare
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function ProgressBar({ progress }) {
  // Two uploads then the analysis. The analysis has no measurable progress, so it pulses.
  const value =
    progress.stage === "old"
      ? progress.percent * 0.45
      : progress.stage === "new"
        ? 45 + progress.percent * 0.45
        : 95;
  return (
    <div
      role="progressbar"
      aria-label="Comparison progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-border"
    >
      <div
        className={`h-full rounded-full bg-primary transition-[width] duration-300 ${
          progress.stage === "analyse" ? "animate-pulse" : ""
        }`}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}

function SpecSlot({
  title,
  tag,
  description,
  slot,
  disabled,
  onFile,
  onClear,
  onApiName,
  onVersion,
  idPrefix,
}) {
  const apiNameError = slot.apiNameTouched || slot.apiName ? validateApiName(slot.apiName) : null;
  const versionError =
    slot.versionTouched || slot.versionLabel ? validateVersionLabel(slot.versionLabel) : null;
  const apiNameErrorId = `${idPrefix}-api-name-error`;
  const versionErrorId = `${idPrefix}-version-error`;
  const isOld = idPrefix === "old";
  return (
    <section className={`${card} flex flex-col gap-5 p-5 sm:p-6`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="text-sm text-muted">{description}</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
            isOld
              ? "bg-subtle text-muted ring-border"
              : "bg-primary-soft text-primary ring-primary/20"
          }`}
        >
          {tag}
        </span>
      </div>
      <Dropzone
        label={`${title} specification`}
        file={slot.file}
        error={slot.fileError}
        disabled={disabled}
        onFile={onFile}
        onClear={onClear}
      />
      <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          API name
          <input
            id={`${idPrefix}-api-name`}
            type="text"
            value={slot.apiName}
            onChange={(event) => onApiName(event.target.value)}
            onBlur={() => onApiName(slot.apiName)}
            disabled={disabled}
            maxLength={100}
            placeholder="orders"
            aria-invalid={apiNameError ? true : undefined}
            aria-describedby={apiNameError ? apiNameErrorId : undefined}
            className={`${inputBase} font-mono font-normal ${apiNameError ? "border-breaking" : ""}`}
          />
          {apiNameError ? (
            <span id={apiNameErrorId} role="alert" className="text-xs text-breaking">
              {apiNameError}
            </span>
          ) : null}
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          <span>
            Version label <span className="text-xs font-normal text-muted">Suggested</span>
          </span>
          <input
            id={`${idPrefix}-version`}
            type="text"
            value={slot.versionLabel}
            onChange={(event) => onVersion(event.target.value)}
            onBlur={() => onVersion(slot.versionLabel)}
            disabled={disabled}
            maxLength={50}
            placeholder={isOld ? "v1" : "v2"}
            aria-invalid={versionError ? true : undefined}
            aria-describedby={versionError ? versionErrorId : undefined}
            className={`${inputBase} font-normal ${versionError ? "border-breaking" : ""}`}
          />
          {versionError ? (
            <span id={versionErrorId} role="alert" className="text-xs text-breaking">
              {versionError}
            </span>
          ) : null}
        </label>
      </div>
    </section>
  );
}
