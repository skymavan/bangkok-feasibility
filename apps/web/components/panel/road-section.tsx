"use client";

import { Plus, Route, X } from "lucide-react";
import { useMemo } from "react";

import { Callout, Section } from "@/components/kit";
import { NumberField } from "@/components/number-field";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import type { RoadCandidate } from "@/lib/api/types";
import { SECTION_ID } from "@/lib/jump";
import { PALETTE } from "@/lib/palette";
import { edgeLengthM, ringEdges } from "@/lib/plot";
import {
  type FrontageDraft,
  MAX_FRONTAGES,
  ROAD_WIDTH_MAX,
  ROAD_WIDTH_MIN,
  ROAD_WIDTH_STEP,
  sidesOffRoad,
} from "@/lib/request";
import { selectRoadMarked, useAppStore } from "@/lib/store";
import { formatCompact, formatNumber } from "@/lib/units";
import { cn } from "@/lib/utils";

const OTHER_ROAD = "__other__";

function candidateName(candidate: RoadCandidate): string {
  return candidate.name_th ?? "Unnamed road";
}

function touchesPlot(candidate: RoadCandidate): boolean {
  return candidate.suggested_edge_indices.length > 0;
}

function sideList(indices: readonly number[]): string {
  const names = indices.map((i) => String(i + 1));
  if (names.length === 1) return `Side ${names[0]} does`;
  return `Sides ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} do`;
}

function candidateLabel(candidate: RoadCandidate): string {
  const name = candidateName(candidate);
  const width =
    typeof candidate.row_width_m === "number"
      ? `${formatCompact(candidate.row_width_m, 1)} m`
      : "width not registered";
  return `${name} · ${width}`;
}

function useEdgeLengths(): number[] {
  const plot = useAppStore((s) => s.plot);
  const siteEdges = useAppStore((s) => s.analysis?.site?.edges);
  const liveEdit = useAppStore((s) => s.liveEdit);
  return useMemo(() => {
    if (!plot) return [];
    // The backend's figures when they describe this outline; otherwise measured for display.
    if (siteEdges && siteEdges.length === plot.length && !liveEdit) {
      const byIndex = new Map(siteEdges.map((e) => [e.index, e.length_m]));
      if (plot.every((_, i) => byIndex.has(i))) return plot.map((_, i) => byIndex.get(i) as number);
    }
    return ringEdges(plot).map(edgeLengthM);
  }, [plot, siteEdges, liveEdit]);
}

function EdgeChips({ frontageIndex }: { frontageIndex: number }) {
  const frontages = useAppStore((s) => s.frontages);
  const hoveredEdge = useAppStore((s) => s.hoveredEdge);
  const setHoveredEdge = useAppStore((s) => s.setHoveredEdge);
  const toggleEdge = useAppStore((s) => s.toggleEdge);
  const setActiveFrontage = useAppStore((s) => s.setActiveFrontage);
  const lengths = useEdgeLengths();

  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Sides facing this road">
      {lengths.map((length, index) => {
        const owner = frontages.findIndex((f) => f.edgeIndices.includes(index));
        const mine = owner === frontageIndex;
        const other = owner >= 0 && !mine;
        return (
          <button
            key={index}
            type="button"
            aria-pressed={mine}
            data-testid={`edge-chip-${frontageIndex}-${index}`}
            title={
              mine
                ? "Faces this road. Click to unmark."
                : other
                  ? `Marked for road ${owner + 1}. Click to move it here.`
                  : "Click to mark this side as facing the road."
            }
            onMouseEnter={() => setHoveredEdge(index)}
            onMouseLeave={() => setHoveredEdge(null)}
            onFocus={() => setHoveredEdge(index)}
            onBlur={() => setHoveredEdge(null)}
            onClick={() => {
              setActiveFrontage(frontageIndex);
              toggleEdge(index);
            }}
            className={cn(
              "rounded-md text-[11px] font-medium transition-colors",
              // Selected: dark text on white inside a 2 px border in the road's colour.
              mine
                ? "border-2 bg-white px-[7px] py-[3px] font-semibold text-foreground"
                : "border border-border bg-background px-2 py-1 text-foreground/75 hover:border-foreground/30",
              other && "border-dashed text-muted-foreground",
              hoveredEdge === index && !mine && "border-foreground/50 bg-muted",
            )}
            style={
              mine
                ? { borderColor: frontageIndex === 1 ? PALETTE.roadSecond : PALETTE.road }
                : undefined
            }
          >
            Side {index + 1}
            <span className="ml-1 font-normal text-muted-foreground">
              {formatNumber(length, 1)} m
            </span>
          </button>
        );
      })}
    </div>
  );
}

function FrontageCard({ frontage, index }: { frontage: FrontageDraft; index: number }) {
  const count = useAppStore((s) => s.frontages.length);
  const active = useAppStore((s) => s.activeFrontage === index);
  const candidates = useAppStore((s) => s.candidates);
  const applyCandidate = useAppStore((s) => s.applyCandidate);
  const setFrontageName = useAppStore((s) => s.setFrontageName);
  const setFrontageWidth = useAppStore((s) => s.setFrontageWidth);
  const setActiveFrontage = useAppStore((s) => s.setActiveFrontage);
  const removeFrontage = useAppStore((s) => s.removeFrontage);
  const setLiveEdit = useAppStore((s) => s.setLiveEdit);
  const anotherRoadMarked = useAppStore(selectRoadMarked);

  const candidate = candidates.find((c) => c.road_id === frontage.roadId) ?? null;
  const registerWidth = typeof candidate?.row_width_m === "number" ? candidate.row_width_m : null;
  const fromRegister = frontage.widthSource === "bma_register";
  const colour = index === 1 ? PALETTE.roadSecond : PALETTE.road;
  const offRoad = sidesOffRoad(frontage.edgeIndices, candidate);

  return (
    <div
      className={cn(
        "rounded-xl border bg-card p-3 transition-colors",
        active && count > 1 ? "border-foreground/30 shadow-sm" : "border-border",
      )}
      data-testid={`frontage-${index}`}
      onPointerDown={() => {
        if (!active) setActiveFrontage(index);
      }}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <span aria-hidden className="h-1 w-5 rounded-full" style={{ background: colour }} />
          Road {index + 1}
          {count > 1 && active ? (
            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              map clicks apply here
            </span>
          ) : null}
        </p>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Remove road ${index + 1}`}
          onClick={() => removeFrontage(index)}
        >
          <X aria-hidden />
        </Button>
      </div>

      <div className="space-y-3">
        <div>
          <p className="mb-1 text-[11px] text-muted-foreground">Road</p>
          {candidates.length ? (
            <Select
              value={candidate ? String(candidate.road_id) : OTHER_ROAD}
              onValueChange={(value: string) => {
                if (value === OTHER_ROAD) {
                  setFrontageName(index, "");
                  return;
                }
                const next = candidates.find((c) => String(c.road_id) === value);
                if (next) applyCandidate(index, next);
              }}
            >
              <SelectTrigger className="h-8 w-full text-xs" aria-label={`Road ${index + 1}`}>
                {/* Name only: the width lives in the field below and may have been edited. */}
                <SelectValue>
                  {candidate ? candidateName(candidate) : "Another road (not in the register)"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {candidates.map((c) => (
                  <SelectItem key={c.road_id} value={String(c.road_id)} className="text-xs">
                    {candidateLabel(c)}
                    <span className="text-muted-foreground">
                      {" "}
                      · {formatNumber(c.distance_m, 0)} m away
                      {touchesPlot(c) ? "" : " · does not touch the plot"}
                    </span>
                  </SelectItem>
                ))}
                <SelectItem value={OTHER_ROAD} className="text-xs">
                  Another road (not in the register)
                </SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <p className="text-xs text-muted-foreground">
              No registered road found nearby. Enter the width below.
            </p>
          )}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor={`road-width-${index}`} className="text-[11px] text-muted-foreground">
              Right-of-way width
            </label>
            <span
              data-testid={`width-source-${index}`}
              className={cn(
                "rounded-full border px-1.5 py-0.5 text-[11px] font-medium leading-none",
                fromRegister
                  ? "border-emerald-600/40 bg-emerald-50 text-emerald-800"
                  : "border-dashed border-amber-600/60 bg-amber-50 text-amber-900",
              )}
            >
              {fromRegister ? "BMA register" : "not in register · confirm"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <NumberField
              id={`road-width-${index}`}
              value={frontage.widthM}
              min={ROAD_WIDTH_MIN}
              max={ROAD_WIDTH_MAX}
              step={ROAD_WIDTH_STEP}
              unit="m"
              className="w-24 shrink-0"
              onChange={(value) => setFrontageWidth(index, value)}
            />
            <Slider
              aria-label={`Road ${index + 1} width`}
              value={[frontage.widthM]}
              min={ROAD_WIDTH_MIN}
              max={ROAD_WIDTH_MAX}
              step={ROAD_WIDTH_STEP}
              onValueChange={(values: number[]) => {
                const next = values[0];
                if (typeof next !== "number" || next === frontage.widthM) return;
                setLiveEdit(true);
                setFrontageWidth(index, next);
              }}
              onValueCommit={() => setLiveEdit(false)}
            />
          </div>
          {!fromRegister && registerWidth !== null && candidate ? (
            <button
              type="button"
              className="mt-1.5 text-[11px] font-medium text-primary underline-offset-2 hover:underline"
              onClick={() => applyCandidate(index, candidate)}
            >
              Use the registered width ({formatCompact(registerWidth, 1)} m)
            </button>
          ) : null}
        </div>

        <div>
          <p className="mb-1 text-[11px] text-muted-foreground">Sides of the plot facing this road</p>
          <EdgeChips frontageIndex={index} />
          {offRoad.length ? (
            <p
              className="mt-1.5 text-xs leading-snug text-amber-800"
              data-testid={`off-road-note-${index}`}
            >
              {sideList(offRoad)} not run along this road in the register. Check that{" "}
              {offRoad.length === 1 ? "it really faces" : "they really face"} it.
            </p>
          ) : null}
          {!frontage.edgeIndices.length && anotherRoadMarked ? (
            <p className="mt-1.5 text-xs leading-snug text-amber-800">
              No side marked for this road yet. Click a side of the plot on the map, or one of the
              chips above.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function RoadSection() {
  const hasPlot = useAppStore((s) => s.plot !== null);
  const drawMode = useAppStore((s) => s.drawMode);
  const frontages = useAppStore((s) => s.frontages);
  const candidates = useAppStore((s) => s.candidates);
  const candidatesNote = useAppStore((s) => s.candidatesNote);
  const candidatesStatus = useAppStore((s) => s.candidatesStatus);
  const addFrontage = useAppStore((s) => s.addFrontage);
  const applyCandidate = useAppStore((s) => s.applyCandidate);

  const marked = useAppStore(selectRoadMarked);

  if (!hasPlot || drawMode === "drawing") {
    // The step is announced before it can be used, so the sequence 1-2-3 is visible.
    return (
      <Section
        title="Road"
        eyebrow="2"
        testId="road-placeholder"
        className="[&_h2]:text-muted-foreground"
      >
        <p className="text-xs leading-relaxed text-muted-foreground">
          Once the plot is drawn, mark the side that faces the road here.
        </p>
      </Section>
    );
  }

  return (
    <Section title="Road" eyebrow="2" testId="road-section" id={SECTION_ID.road}>
      <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
        The road&rsquo;s width sets how tall and how large the building may be. Click a side of the
        plot on the map to mark it as facing the road.
      </p>

      {!marked ? (
        <Callout
          tone="warning"
          title="No side faces a road yet"
          className="mb-3"
          role="status"
        >
          <span data-testid="no-road-callout">
            The figures below ignore the road setback and the road height limit. No concept can
            comply until you mark a side: click a side on the map or{" "}
            {frontages.length ? "a Side chip" : "pick a road below"}.
          </span>
        </Callout>
      ) : null}

      {!frontages.length ? (
        <div className="space-y-3">
          {candidates.length ? (
            <div className="space-y-1.5">
              <p className="text-[11px] text-muted-foreground">Registered roads nearby</p>
              {candidates.slice(0, 4).map((c) => (
                <button
                  key={c.road_id}
                  type="button"
                  onClick={() => applyCandidate(0, c)}
                  className="flex w-full items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-left text-xs transition-colors hover:border-primary/40 hover:bg-accent/60"
                >
                  <Route className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium">{candidateLabel(c)}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {formatNumber(c.distance_m, 0)} m away
                    {touchesPlot(c) ? "" : " · does not touch the plot"}
                  </span>
                </button>
              ))}
            </div>
          ) : candidatesStatus === "loading" ? (
            <p className="text-xs text-muted-foreground">Looking for registered roads nearby…</p>
          ) : null}
          <Button variant="outline" size="sm" onClick={addFrontage}>
            <Plus aria-hidden />
            Add a road by hand
          </Button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {frontages.map((frontage, index) => (
            <FrontageCard key={frontage.id} frontage={frontage} index={index} />
          ))}
          {frontages.length < MAX_FRONTAGES ? (
            <Button variant="outline" size="sm" onClick={addFrontage} data-testid="add-second-road">
              <Plus aria-hidden />
              Add second road
              <span className="font-normal text-muted-foreground">(corner plot)</span>
            </Button>
          ) : null}
        </div>
      )}

      {candidatesNote ? (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{candidatesNote}</p>
      ) : null}
    </Section>
  );
}
