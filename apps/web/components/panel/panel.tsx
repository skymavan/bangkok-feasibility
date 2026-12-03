"use client";

import { RefreshCw, WifiOff } from "lucide-react";

import { Results } from "@/components/results/results";
import { SummaryBar } from "@/components/results/summary-bar";
import { Button } from "@/components/ui/button";
import { API_BASE } from "@/lib/api/client";
import { useAppStore } from "@/lib/store";

import { BuildingSection } from "./building-section";
import { PlotSection } from "./plot-section";
import { RoadSection } from "./road-section";

function ApiBanner() {
  const api = useAppStore((s) => s.api);
  const message = useAppStore((s) => s.apiMessage);
  const retry = useAppStore((s) => s.retry);
  if (api !== "down") return null;
  return (
    <div
      role="alert"
      data-testid="api-banner"
      className="flex items-start gap-3 border-b border-red-200 bg-red-50 px-5 py-3 text-xs leading-relaxed text-red-900"
    >
      <WifiOff className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{message ?? "The analysis service cannot be reached."}</p>
        <p className="text-red-800/80">
          You can keep drawing; results will update when the connection returns.
          <span className="block truncate text-[11px] text-red-800/60">{API_BASE}</span>
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={retry} className="shrink-0 bg-white">
        <RefreshCw aria-hidden />
        Retry
      </Button>
    </div>
  );
}

export function Panel() {
  const hasPlot = useAppStore((s) => s.plot !== null);
  return (
    <aside
      className="figures flex h-full w-[432px] shrink-0 flex-col border-r border-border bg-background"
      aria-label="Inputs and results"
    >
      <header className="shrink-0 border-b border-border px-5 pb-4 pt-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
          Feasibility study
        </p>
        <h1 className="mt-1 text-[19px] font-semibold leading-tight tracking-tight">
          Plot Feasibility <span className="font-normal text-muted-foreground">— Bangkok</span>
        </h1>
        {hasPlot ? null : (
          <p
            className="mt-1.5 text-[13px] leading-snug text-muted-foreground"
            data-testid="panel-subtitle"
          >
            Draw a plot, say which road it faces, and see what the rules let you build.
          </p>
        )}
      </header>

      <div
        // `relative` keeps visually hidden form inputs (absolutely positioned)
        // inside this scroll area; without it they stretch the document.
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
        data-testid="panel-scroll"
      >
        <SummaryBar />
        <ApiBanner />
        <PlotSection />
        <RoadSection />
        <BuildingSection />
        <Results />
        <footer className="px-5 py-5 text-xs leading-relaxed text-muted-foreground">
          Data: Bangkok Metropolitan Administration (BMA) City Planning Department GIS. Rules:
          Bangkok Comprehensive Plan B.E. 2556 and building-control regulations. Indicative, not a
          permit decision.
        </footer>
      </div>
    </aside>
  );
}
