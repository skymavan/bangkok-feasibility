"use client";

import { CircleAlert, CircleCheck, CircleX } from "lucide-react";

import { conceptsStatus } from "@/lib/checklist";
import { SECTION_ID, jumpTo } from "@/lib/jump";
import { selectRoadMarked, useAppStore } from "@/lib/store";
import { formatArea } from "@/lib/units";
import { cn } from "@/lib/utils";

const JUMPS = [
  { id: SECTION_ID.limits, label: "Limits" },
  { id: SECTION_ID.concepts, label: "Concepts" },
  { id: SECTION_ID.rules, label: "Rules" },
] as const;

function Status() {
  const roadMarked = useAppStore(selectRoadMarked);
  const concepts = useAppStore((s) => s.analysis?.concepts);
  const failed = useAppStore((s) => s.analysisStatus === "error");

  if (failed) {
    // The figures beside this are from the last successful run.
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold leading-none text-red-700">
        <CircleAlert className="size-3.5" aria-hidden />
        Not updated
      </span>
    );
  }
  if (!roadMarked) {
    return (
      <button
        type="button"
        onClick={() => jumpTo(SECTION_ID.road)}
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-700 px-2 py-1 text-[11px] font-semibold leading-none text-white hover:bg-red-800"
      >
        <CircleX className="size-3.5" aria-hidden />
        No road marked
      </button>
    );
  }
  const { passing, total, text } = conceptsStatus(concepts ?? []);
  const Icon = passing && passing === total ? CircleCheck : passing ? CircleAlert : CircleX;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold leading-none",
        passing && passing === total
          ? "text-emerald-700"
          : passing
            ? "text-amber-800"
            : "text-red-700",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {text}
    </span>
  );
}

/** The answer in two lines, pinned to the top of the panel while the detail scrolls. */
export function SummaryBar() {
  const hasPlot = useAppStore((s) => s.plot !== null);
  const plotIssue = useAppStore((s) => s.plotIssue);
  const drawMode = useAppStore((s) => s.drawMode);
  const ok = useAppStore((s) => s.analysis?.ok === true);
  const zone = useAppStore((s) => s.analysis?.zone?.code ?? null);
  const limits = useAppStore((s) => s.analysis?.limits ?? null);

  if (!hasPlot || plotIssue || drawMode === "drawing" || !ok || !limits) return null;

  return (
    <div
      role="region"
      aria-label="Summary of the result"
      data-testid="summary-bar"
      className="sticky top-0 z-10 border-b border-border bg-background/95 px-5 py-2 backdrop-blur"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-baseline gap-2 text-[13px] leading-tight">
          {zone ? (
            <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold">{zone}</span>
          ) : null}
          <span className="font-semibold">{formatArea(limits.max_gfa_m2)}</span>
          <span className="truncate text-xs text-muted-foreground">max floor area</span>
        </p>
        <Status />
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-3 text-[11px] leading-tight">
        <p className="min-w-0 truncate text-muted-foreground" title={limits.binding_constraint}>
          Limited by: {limits.binding_constraint}
        </p>
        <nav aria-label="Jump to a section" className="flex shrink-0 gap-2.5">
          {JUMPS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => jumpTo(id)}
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
