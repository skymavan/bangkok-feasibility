"use client";

import { MousePointerClick, PencilLine, Trash, Undo2, X } from "lucide-react";

import { Callout, Section, Stat } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { PLOT_ISSUE_TEXT } from "@/lib/plot";
import { SAMPLE_PLOTS } from "@/lib/samples";
import { useAppStore } from "@/lib/store";
import { formatArea, formatMetres, formatThaiArea } from "@/lib/units";

function SamplePicker({ compact }: { compact: boolean }) {
  const replacePlot = useAppStore((s) => s.replacePlot);
  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
        <span>Samples</span>
        {SAMPLE_PLOTS.map((sample, i) => (
          <button
            key={sample.id}
            type="button"
            title={`${sample.name}. ${sample.description}`}
            data-testid={`sample-${sample.id}`}
            onClick={() => replacePlot(sample.ring, sample.frontage)}
            className="rounded-md border border-border px-2 py-1 font-medium text-foreground/80 transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground"
          >
            {i + 1} · {sample.name.split(" on a ")[1] ?? sample.name}
          </button>
        ))}
      </div>
    );
  }
  return (
    <ul className="space-y-1.5">
      {SAMPLE_PLOTS.map((sample, i) => (
        <li key={sample.id}>
          <button
            type="button"
            data-testid={`sample-${sample.id}`}
            onClick={() => replacePlot(sample.ring, sample.frontage)}
            className="group flex w-full items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/60"
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-xs font-semibold text-foreground/70 group-hover:bg-primary group-hover:text-primary-foreground">
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-foreground">{sample.name}</span>
              <span className="block text-xs leading-snug text-muted-foreground">
                {sample.description}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PlotSection() {
  const plot = useAppStore((s) => s.plot);
  const plotIssue = useAppStore((s) => s.plotIssue);
  const drawMode = useAppStore((s) => s.drawMode);
  const startDrawing = useAppStore((s) => s.startDrawing);
  const cancelDrawing = useAppStore((s) => s.cancelDrawing);
  const clearPlot = useAppStore((s) => s.clearPlot);
  const restorePlot = useAppStore((s) => s.restorePlot);
  const canRestore = useAppStore((s) => s.restorePoint !== null);
  const site = useAppStore((s) => s.analysis?.site ?? null);

  if (drawMode === "drawing") {
    return (
      <Section title="Plot" eyebrow="1">
        <div className="rounded-lg border border-primary/30 bg-accent/60 px-3 py-3 text-xs leading-relaxed text-accent-foreground">
          <p className="flex items-center gap-2 text-[13px] font-semibold">
            <MousePointerClick className="size-4" aria-hidden />
            Drawing on the map
          </p>
          <p className="mt-1">
            Click each corner of the plot in turn. Click the first corner again, or press Enter, to
            close the outline. Esc starts over.
          </p>
        </div>
        <Button variant="outline" size="sm" className="mt-3" onClick={cancelDrawing}>
          <X aria-hidden />
          Cancel drawing
        </Button>
      </Section>
    );
  }

  if (!plot) {
    return (
      <Section title="Start with your plot" eyebrow="1" testId="empty-state">
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          Outline the land on the map, then mark the side that faces a public road. The rules, the
          buildable volume and concept designs appear as you go.
        </p>
        <Button className="mt-4 w-full" size="lg" onClick={startDrawing} data-testid="draw-plot">
          <PencilLine aria-hidden />
          Draw plot on the map
        </Button>
        {canRestore ? (
          <Button
            variant="outline"
            className="mt-2 w-full"
            onClick={restorePlot}
            data-testid="restore-plot"
          >
            <Undo2 aria-hidden />
            Restore the cleared plot
          </Button>
        ) : null}
        <p className="mb-2 mt-5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
          Or try a sample plot
        </p>
        <SamplePicker compact={false} />
      </Section>
    );
  }

  const frontageLength = site?.frontages?.length
    ? site.frontages.reduce((sum, f) => sum + (Number.isFinite(f.length_m) ? f.length_m : 0), 0)
    : null;

  return (
    <Section
      title="Plot"
      eyebrow="1"
      testId="plot-section"
      aside={
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="xs" onClick={startDrawing} data-testid="draw-plot">
            <PencilLine aria-hidden />
            Redraw
          </Button>
          <Button variant="ghost" size="xs" onClick={clearPlot} data-testid="clear-plot">
            <Trash aria-hidden />
            Clear
          </Button>
        </div>
      }
    >
      {plotIssue ? (
        <Callout tone="error" title="This outline cannot be analysed" role="alert" className="mb-3">
          {PLOT_ISSUE_TEXT[plotIssue]}
        </Callout>
      ) : null}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3" data-testid="site-card">
        <Stat
          label="Plot area"
          value={site ? formatArea(site.area_m2) : "—"}
          sub={site ? formatThaiArea(site.area_m2) : "rai · ngan · sq wah"}
        />
        <Stat
          label="Perimeter"
          value={site ? formatMetres(site.perimeter_m) : "—"}
          sub={`${plot.length} sides`}
        />
        <Stat
          label="Road frontage"
          value={frontageLength !== null ? formatMetres(frontageLength) : "—"}
          sub={
            site?.frontages?.length
              ? `${site.frontages.length} road${site.frontages.length > 1 ? "s" : ""} marked`
              : "No road marked yet"
          }
          className="col-span-2"
        />
      </dl>
      <div className="mt-4">
        <SamplePicker compact />
      </div>
    </Section>
  );
}
