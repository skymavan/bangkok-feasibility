"use client";

import { Layers, Map as MapIcon, Satellite } from "lucide-react";

import { cn } from "@/lib/utils";
import { type Basemap, selectRoadMarked, useAppStore } from "@/lib/store";

const BASEMAPS: { id: Basemap; label: string; icon: typeof MapIcon }[] = [
  { id: "satellite", label: "Satellite", icon: Satellite },
  { id: "streets", label: "Streets", icon: MapIcon },
];

export function MapControls({ hasStreets }: { hasStreets: boolean }) {
  const basemap = useAppStore((s) => s.basemap);
  const setBasemap = useAppStore((s) => s.setBasemap);
  const showZoning = useAppStore((s) => s.showZoning);
  const setShowZoning = useAppStore((s) => s.setShowZoning);
  const drawMode = useAppStore((s) => s.drawMode);
  const drawNotice = useAppStore((s) => s.drawNotice);
  const hasPlot = useAppStore((s) => s.plot !== null);
  const roadMarked = useAppStore(selectRoadMarked);

  const hint =
    drawMode === "drawing"
      ? "Click to place each corner. Click the first corner again (or press Enter) to close the plot. Esc starts over."
      : !hasPlot
        ? null
        : !roadMarked
          ? "Click a side of the plot to mark it as facing the road"
          : "Drag a corner to reshape · drag a midpoint to add a corner · right-click a corner to remove it · click a side to mark or unmark it";

  return (
    <>
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
        <div
          className="pointer-events-auto flex rounded-lg border border-black/5 bg-white/95 p-0.5 shadow-sm backdrop-blur"
          role="group"
          aria-label="Basemap"
        >
          {BASEMAPS.map(({ id, label, icon: Icon }) => {
            const disabled = id === "streets" && !hasStreets;
            const active = hasStreets ? basemap === id : id === "satellite";
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                title={disabled ? "The street basemap could not be loaded" : `${label} basemap`}
                onClick={() => setBasemap(id)}
                className={cn(
                  "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                  active ? "bg-foreground text-background" : "text-foreground/70 hover:bg-black/5",
                  disabled && "cursor-not-allowed opacity-40",
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-pressed={showZoning}
          onClick={() => setShowZoning(!showZoning)}
          className={cn(
            "pointer-events-auto flex h-8 items-center gap-1.5 rounded-lg border border-black/5 px-2.5 text-xs font-medium shadow-sm backdrop-blur transition-colors",
            showZoning ? "bg-foreground text-background" : "bg-white/95 text-foreground/70 hover:bg-white",
          )}
        >
          <Layers className="size-3.5" aria-hidden />
          Zoning
        </button>
      </div>

      {drawNotice ? (
        <div
          role="alert"
          className="absolute left-1/2 top-14 w-[min(92%,26rem)] -translate-x-1/2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-xs font-medium text-red-800 shadow-sm"
        >
          {drawNotice}
        </div>
      ) : null}

      {hint ? (
        <div data-testid="map-hint" className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-7rem)] rounded-lg bg-black/70 px-3 py-1.5 text-xs leading-snug text-white backdrop-blur-sm">
          {hint}
        </div>
      ) : null}
    </>
  );
}
