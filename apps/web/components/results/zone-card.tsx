"use client";

import { TrainFront } from "lucide-react";

import { Callout, Section, Stat, StatusIcon, VerificationBadge } from "@/components/kit";
import { useAppStore } from "@/lib/store";
import { formatCompact, formatNumber, formatPercent } from "@/lib/units";

function safeColour(colour: string | undefined): string {
  return colour && /^#[0-9a-fA-F]{3,8}$/.test(colour) ? colour : "#d4d4d4";
}

export function ZoneCard() {
  const analysisZone = useAppStore((s) => s.analysis?.zone ?? null);
  const lookup = useAppStore((s) => s.zoneLookup);
  const zone = analysisZone ?? lookup?.zone ?? null;

  if (!zone) {
    if (!lookup) return null;
    return (
      <Section title="Zone" testId="zone-card">
        <Callout tone="warning" title="No land-use zone found here">
          {lookup.note ?? "The plot is outside the zoning data this tool holds."}
        </Callout>
      </Section>
    );
  }

  return (
    <Section
      title="Zone"
      testId="zone-card"
      aside={
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          Rule set <VerificationBadge status={zone.rule_set} />
        </span>
      }
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="mt-0.5 size-10 shrink-0 rounded-lg border border-black/10"
          style={{ background: safeColour(zone.colour) }}
        />
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold leading-tight tracking-tight">
            <span data-testid="zone-code">{zone.code}</span>
            {zone.subzone && zone.subzone !== zone.code ? (
              <span className="text-xs font-medium text-muted-foreground" data-testid="zone-subzone">
                sub-zone {zone.subzone}
              </span>
            ) : null}
          </p>
          <p className="text-[13px] leading-snug text-foreground/85">{zone.name_en}</p>
          <p className="text-xs leading-snug text-muted-foreground" lang="th">
            {zone.name_th}
          </p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
        <Stat label="Floor area ratio (FAR)" value={`${formatCompact(zone.far, 2)} : 1`} />
        <Stat label="Open space ratio (OSR)" value={formatPercent(zone.osr_pct, zone.osr_pct % 1 ? 1 : 0)} />
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {zone.plan_name}
        {zone.plan_version ? ` · plan version ${zone.plan_version}` : ""}
        {zone.source === "override" ? " · zone set by hand" : " · from BMA zoning map"}
      </p>
      {zone.other_zones_touched?.length ? (
        <Callout tone="warning" className="mt-3" title="The plot touches other zones">
          Also touches {zone.other_zones_touched.join(", ")}. The zone covering most of the plot is
          applied; check the boundary on the official map.
        </Callout>
      ) : null}
      {zone.rule_set !== "verified" ? (
        <p className="mt-3 text-xs leading-relaxed text-amber-900">
          {zone.rule_set === "provisional"
            ? "The rules for this zone have not been checked against the legal text line by line. Treat the figures as indicative."
            : "This tool does not hold a rule set for this zone, so most checks cannot be made."}
        </p>
      ) : null}
    </Section>
  );
}

export function StationCard() {
  const station = useAppStore((s) => s.analysis?.station ?? null);
  if (!station) return null;
  const nearest = station.nearest;
  return (
    <Section
      title="Mass-transit station test"
      testId="station-card"
      aside={<VerificationBadge status={station.verification} />}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-800">
          <TrainFront className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          {nearest ? (
            <>
              <p className="text-[13px] font-medium leading-snug" lang="th">
                {nearest.name_th}
              </p>
              <p className="text-xs text-muted-foreground">
                {nearest.line}
                {nearest.operational ? "" : " · under construction"} ·{" "}
                {formatNumber(nearest.distance_m, 0)} m from the plot
              </p>
            </>
          ) : (
            <p className="text-[13px] font-medium">No station found nearby</p>
          )}
          <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium">
            <StatusIcon status={station.within_500m ? "pass" : "info"} />
            {station.within_500m ? "Within 500 m of a station" : "Not within 500 m of a station"}
          </p>
        </div>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{station.method}</p>
    </Section>
  );
}
