"use client";

import { RefreshCw } from "lucide-react";

import {
  Callout,
  Section,
  SkeletonLines,
  VerificationBadge,
  VerificationLegend,
} from "@/components/kit";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/lib/store";

import { Concepts } from "./concepts";
import { Envelopes } from "./envelopes";
import { LimitsCard } from "./limits-card";
import { OverlaysCard } from "./overlays-card";
import { RulesList } from "./rules";
import { StationCard, ZoneCard } from "./zone-card";

function Notices() {
  const analysis = useAppStore((s) => s.analysis);
  const status = useAppStore((s) => s.analysisStatus);
  const message = useAppStore((s) => s.analysisMessage);
  const retry = useAppStore((s) => s.retry);

  const errors = analysis?.errors ?? [];
  const warnings = analysis?.warnings ?? [];
  const failed = analysis ? !analysis.ok : false;

  if (status !== "error" && !failed && !errors.length && !warnings.length) return null;

  return (
    <div className="space-y-2 border-b border-border px-5 py-4" data-testid="notices">
      {status === "error" ? (
        <Callout tone="error" title="The analysis could not be updated" role="alert">
          <p>{message ?? "Please try again."}</p>
          {analysis ? <p>The figures below are from the last successful run.</p> : null}
          <Button variant="outline" size="xs" className="mt-2 bg-white" onClick={retry}>
            <RefreshCw aria-hidden />
            Try again
          </Button>
        </Callout>
      ) : null}
      {failed || errors.length ? (
        <Callout
          tone="error"
          title={failed ? "This plot could not be analysed" : "Problems reported"}
          role="alert"
        >
          {errors.length ? (
            <ul className="list-disc space-y-0.5 pl-4" data-testid="analysis-errors">
              {errors.map((error, i) => (
                <li key={i}>{error}</li>
              ))}
            </ul>
          ) : (
            <p>The service did not say why. Adjust the plot or the road and try again.</p>
          )}
        </Callout>
      ) : null}
      {warnings.length ? (
        <Callout tone="warning" title={warnings.length > 1 ? "Things to check" : "Something to check"}>
          <ul className="list-disc space-y-0.5 pl-4" data-testid="analysis-warnings">
            {warnings.map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
        </Callout>
      ) : null}
    </div>
  );
}

function AssumptionsList() {
  const assumptions = useAppStore((s) => s.analysis?.assumptions);
  if (!assumptions?.length) return null;
  return (
    <Section
      title="Assumptions behind these figures"
      testId="assumptions"
      collapsible
      aside={<span className="text-[11px] text-muted-foreground">{assumptions.length}</span>}
    >
      <ul className="space-y-2.5">
        {assumptions.map((assumption) => (
          <li key={assumption.id} className="flex items-start gap-2.5 text-xs leading-relaxed">
            <VerificationBadge status={assumption.status} compact className="mt-0.5" />
            <span className="text-foreground/85">{assumption.text}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Results() {
  const hasPlot = useAppStore((s) => s.plot !== null);
  const plotIssue = useAppStore((s) => s.plotIssue);
  const drawMode = useAppStore((s) => s.drawMode);
  const analysis = useAppStore((s) => s.analysis);
  const status = useAppStore((s) => s.analysisStatus);

  if (!hasPlot || drawMode === "drawing") return null;
  if (plotIssue) return null; // explained in the plot section

  const waiting = !analysis && (status === "loading" || status === "idle");

  return (
    <div data-testid="results" aria-busy={status === "loading"}>
      <Notices />
      <div className="border-b border-border bg-muted/40 px-5 py-3">
        <VerificationLegend />
      </div>
      <ZoneCard />
      <OverlaysCard />
      {waiting ? (
        <Section title="Working out what fits">
          <SkeletonLines lines={4} />
        </Section>
      ) : null}
      {analysis?.ok ? (
        <>
          <StationCard />
          <LimitsCard />
          <Envelopes />
          <Concepts />
          <RulesList />
          <AssumptionsList />
        </>
      ) : null}
    </div>
  );
}
