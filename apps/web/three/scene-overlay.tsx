"use client";

import { Check, ChevronDown, RotateCcw } from "lucide-react";

import { PALETTE } from "@/lib/palette";
import { type SceneLayers, useAppStore } from "@/lib/store";
import { formatNumber } from "@/lib/units";
import { cn } from "@/lib/utils";

const TOGGLES: { id: keyof SceneLayers; label: string }[] = [
  { id: "surroundings", label: "Surroundings" },
  { id: "roads", label: "Roads" },
  { id: "setbacks", label: "Setbacks" },
  { id: "envelope", label: "Envelope" },
  { id: "concept", label: "Concept" },
  { id: "heightPlane", label: "Height plane" },
  { id: "labels", label: "Labels" },
];

function Swatch({
  colour,
  variant = "solid",
}: {
  colour: string;
  variant?: SwatchVariant;
}) {
  const style: React.CSSProperties =
    variant === "line"
      ? { background: colour, height: 3, borderRadius: 2 }
      : variant === "hatch"
        ? {
            backgroundImage: `repeating-linear-gradient(45deg, ${colour} 0 2px, ${colour}33 2px 5px)`,
          }
        : variant === "glass"
          ? { background: `${colour}55`, border: `1px solid ${PALETTE.envelopeEdge}` }
          : variant === "ghost"
            ? { background: `${colour}40`, border: `1px dashed ${colour}` }
            : { background: colour };
  return <span aria-hidden className="inline-block h-3 w-4 shrink-0 rounded-[3px]" style={style} />;
}

type SwatchVariant = "solid" | "line" | "hatch" | "glass" | "ghost";

/** Each legend entry belongs to the layer that draws it; `plot` entries need a plot. */
const LEGEND: {
  label: string;
  colour: string;
  variant?: SwatchVariant;
  layer: keyof SceneLayers | "plot";
}[] = [
  { label: "Plot boundary", colour: PALETTE.boundary, variant: "line", layer: "plot" },
  { label: "Road frontage", colour: PALETTE.road, variant: "line", layer: "plot" },
  { label: "Road setback", colour: PALETTE.roadSetback, variant: "hatch", layer: "setbacks" },
  {
    label: "Boundary setback",
    colour: PALETTE.boundarySetback,
    variant: "hatch",
    layer: "setbacks",
  },
  { label: "Buildable envelope", colour: PALETTE.envelope, variant: "glass", layer: "envelope" },
  { label: "Road height plane", colour: PALETTE.heightPlane, variant: "glass", layer: "heightPlane" },
  { label: "Residential floors", colour: PALETTE.residential, layer: "concept" },
  { label: "Parking floors", colour: PALETTE.parking, layer: "concept" },
  { label: "Surveyed height", colour: PALETTE.building, layer: "surroundings" },
  { label: "Assumed height", colour: PALETTE.buildingDefault, layer: "surroundings" },
  { label: "Existing, on the plot", colour: PALETTE.ghost, variant: "ghost", layer: "surroundings" },
  { label: "Road as modelled", colour: PALETTE.roadSurface, layer: "roads" },
];

export function SceneOverlay() {
  const layers = useAppStore((s) => s.layers);
  const toggleLayer = useAppStore((s) => s.toggleLayer);
  const requestFrame = useAppStore((s) => s.requestFrame);
  const hasPlot = useAppStore((s) => s.plot !== null);
  const hasResult = useAppStore((s) => Boolean(s.analysis?.site));
  const context = useAppStore((s) => s.context);
  const contextStatus = useAppStore((s) => s.contextStatus);
  const contextMessage = useAppStore((s) => s.contextMessage);
  const hasPlanePlane = useAppStore((s) => Boolean(s.analysis?.constraints?.height_plane));

  const buildings = context?.buildings ?? [];
  const legend = LEGEND.filter((entry) =>
    entry.layer === "plot" ? hasPlot : layers[entry.layer] && (hasPlot || entry.layer === "surroundings"),
  );
  const assumedHeights = buildings.filter((b) => b.height_source === "default").length;

  return (
    <div className="@container pointer-events-none absolute inset-0 [&>*]:pointer-events-auto">
      <div
        className="absolute right-3 top-3 flex max-w-[calc(100%-1.5rem)] flex-wrap justify-end gap-1"
        role="group"
        aria-label="3D layers"
      >
        {TOGGLES.map(({ id, label }) => {
          const on = layers[id];
          const disabled = id === "heightPlane" && hasResult && !hasPlanePlane;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              title={disabled ? "No road height plane applies to this plot" : undefined}
              onClick={() => toggleLayer(id)}
              className={cn(
                "flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium shadow-sm backdrop-blur transition-colors",
                on
                  ? "border-foreground/80 bg-foreground/90 text-background"
                  : "border-black/10 bg-white/85 text-foreground/65 hover:bg-white",
                disabled && "cursor-not-allowed opacity-40",
              )}
            >
              {on ? <Check className="size-3" aria-hidden /> : null}
              {label}
            </button>
          );
        })}
      </div>

      <details
        open
        data-testid="scene-legend"
        className="group absolute bottom-3 left-3 max-w-[calc(100%-7.5rem)] rounded-xl border border-black/5 bg-white/90 text-[11px] leading-none text-foreground/80 shadow-sm backdrop-blur"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3 py-2 font-semibold text-foreground/80 [&::-webkit-details-marker]:hidden">
          Legend
          <ChevronDown
            className="size-3.5 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <div className="px-3 pb-2.5">
          {legend.length ? (
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 @2xl:grid-cols-2">
              {legend.map((entry) => (
                <li key={entry.label} className="flex items-center gap-2 whitespace-nowrap">
                  <Swatch colour={entry.colour} variant={entry.variant} /> {entry.label}
                </li>
              ))}
            </ul>
          ) : null}
          <p
            className={cn(
              "max-w-80 text-xs leading-snug text-foreground/70",
              legend.length && "mt-2 border-t border-black/5 pt-2",
            )}
          >
            {context
              ? `${formatNumber(buildings.length)} surrounding buildings from BMA survey data` +
                (assumedHeights
                  ? ` · ${formatNumber(assumedHeights)} with no surveyed height, shown at an assumed height`
                  : "")
              : contextStatus === "error"
                ? (contextMessage ?? "Surroundings could not be loaded.")
                : "Loading surroundings…"}
          </p>
          {context?.notes?.length ? (
            <p className="mt-1 max-w-80 text-xs leading-snug text-amber-800">
              {context.notes.join(" ")}
            </p>
          ) : null}
        </div>
      </details>

      <button
        type="button"
        onClick={requestFrame}
        className="absolute bottom-3 right-3 flex h-8 items-center gap-1.5 rounded-lg border border-black/5 bg-white/95 px-2.5 text-xs font-medium text-foreground/80 shadow-sm backdrop-blur hover:bg-white"
      >
        <RotateCcw className="size-3.5" aria-hidden />
        Reset view
      </button>

      {!hasPlot ? (
        // Centred, clear of the layer pills however many rows they wrap to.
        <div className="pointer-events-none! absolute left-1/2 top-1/2 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/70 px-3.5 py-1.5 text-center text-xs text-white backdrop-blur-sm">
          Draw a plot or pick a sample to see what fits here
        </div>
      ) : null}
    </div>
  );
}
