"use client";

import { Ban, CircleCheck } from "lucide-react";

import { Callout, Section, Stat } from "@/components/kit";
import type { Envelope, EnvelopeId } from "@/lib/api/types";
import { useAppStore } from "@/lib/store";
import { formatArea, formatHeightLimit, formatMetres, formatUpTo, formatVolume } from "@/lib/units";
import { cn } from "@/lib/utils";

const SHORT: Record<EnvelopeId, string> = { low: "Low-rise", mid: "Mid-rise", high: "High-rise" };
const ORDER: EnvelopeId[] = ["low", "mid", "high"];

function hasGeometry(envelope: Envelope): boolean {
  return (envelope.mesh?.indices?.length ?? 0) > 0 && envelope.footprint_area_m2 > 0;
}

function EnvelopeTab({ envelope, selected }: { envelope: Envelope; selected: boolean }) {
  const selectEnvelope = useAppStore((s) => s.selectEnvelope);
  const Icon = envelope.available ? CircleCheck : Ban;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      data-testid={`envelope-${envelope.id}`}
      data-available={envelope.available ? "true" : "false"}
      title={envelope.available ? envelope.label : (envelope.unavailable_reason ?? "Not available")}
      onClick={() => selectEnvelope(envelope.id)}
      className={cn(
        "flex min-w-0 flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors",
        selected
          ? "border-primary bg-accent/70 ring-1 ring-primary"
          : "border-border bg-card hover:border-foreground/25",
        !envelope.available && "border-dashed",
      )}
    >
      <span
        className={cn(
          "flex items-center gap-1 text-xs font-semibold",
          !envelope.available && "text-muted-foreground",
        )}
      >
        <Icon
          className={cn("size-3.5", envelope.available ? "text-emerald-600" : "text-zinc-400")}
          aria-hidden
        />
        {SHORT[envelope.id] ?? envelope.id}
      </span>
      <span className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
        {envelope.available
          ? hasGeometry(envelope)
            ? formatUpTo(envelope.peak_height_m)
            : "no room"
          : "not available"}
      </span>
    </button>
  );
}

export function Envelopes() {
  const envelopes = useAppStore((s) => s.analysis?.envelopes);
  const frontages = useAppStore((s) => s.analysis?.site?.frontages);
  const selectedId = useAppStore((s) => s.selectedEnvelope);
  if (!envelopes?.length) return null;

  const ordered = [...envelopes].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  const selected = ordered.find((e) => e.id === selectedId) ?? ordered[0];
  const empty = !hasGeometry(selected);

  return (
    <Section title="Buildable envelope" testId="envelopes">
      <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
        The space a building may fill, for each height class. Pick one to see it on the map and in
        3D.
      </p>
      <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Height class">
        {ordered.map((envelope) => (
          <EnvelopeTab
            key={envelope.id}
            envelope={envelope}
            selected={envelope.id === selected.id}
          />
        ))}
      </div>

      <div className="mt-3" role="tabpanel" data-testid="envelope-detail">
        <p className="text-[13px] font-medium leading-snug">{selected.label}</p>
        <p className="text-xs text-muted-foreground">{selected.height_class}</p>

        {!selected.available ? (
          <Callout tone="warning" className="mt-2.5" title="Not available for this plot">
            {selected.unavailable_reason ?? "The conditions for this height class are not met."}
            {!empty ? " It is shown greyed in 3D for reference." : ""}
          </Callout>
        ) : null}

        {empty ? (
          <Callout tone="info" className="mt-2.5">
            {selected.available
              ? "Nothing fits in this height class once the setbacks are applied."
              : "No volume to show for this height class."}
          </Callout>
        ) : (
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
            <Stat
              label="Setback from the road"
              value={
                selected.road_setback_m?.length
                  ? selected.road_setback_m.map((m) => formatMetres(m, m % 1 ? 2 : 0)).join(" · ")
                  : "—"
              }
              sub={
                selected.road_setback_m?.length > 1
                  ? (frontages ?? []).map((f) => `road ${f.index + 1}`).join(" · ")
                  : "from the road boundary"
              }
            />
            <Stat
              label="Setback from other boundaries"
              value={formatMetres(selected.boundary_setback_m, selected.boundary_setback_m % 1 ? 2 : 0)}
            />
            <Stat label="Footprint" value={formatArea(selected.footprint_area_m2)} />
            <Stat label="Peak height" value={formatHeightLimit(selected.peak_height_m)} />
            <Stat label="Volume" value={formatVolume(selected.volume_m3)} />
            <Stat
              label="Floor-plate capacity"
              value={formatArea(selected.gfa_capacity_m2)}
              sub={`${selected.slices?.length ?? 0} storeys fit, before the FAR limit`}
            />
          </dl>
        )}
      </div>
    </Section>
  );
}
