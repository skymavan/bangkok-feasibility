import type { Map as MapLibreMap } from "maplibre-gl";
import {
  type GeoJSONStoreFeatures,
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";

import { PALETTE } from "@/lib/palette";
import { type Ring, closeRing, openRing } from "@/lib/plot";

type Hex = `#${string}`;
const ACCENT = PALETTE.accent as Hex;
const WHITE: Hex = "#ffffff";

export interface DrawCallbacks {
  /** The closing click produced an outline that crosses itself. */
  onInvalidFinish: () => void;
}

export function createDraw(map: MapLibreMap, callbacks: DrawCallbacks): TerraDraw {
  return new TerraDraw({
    adapter: new TerraDrawMapLibreGLAdapter({ map, coordinatePrecision: 9 }),
    modes: [
      new TerraDrawPolygonMode({
        validation: (feature, { updateType }) => {
          if (updateType !== "finish") return { valid: true };
          const result = ValidateNotSelfIntersecting(feature);
          if (!result.valid) callbacks.onInvalidFinish();
          return result;
        },
        styles: {
          fillColor: ACCENT,
          fillOpacity: 0.12,
          outlineColor: WHITE,
          outlineWidth: 2.5,
          closingPointColor: WHITE,
          closingPointWidth: 6,
          closingPointOutlineColor: ACCENT,
          closingPointOutlineWidth: 2.5,
        },
      }),
      new TerraDrawSelectMode({
        allowManualDeselection: false,
        flags: {
          polygon: {
            feature: {
              draggable: true,
              selfIntersectable: false,
              coordinates: { midpoints: true, draggable: true, deletable: true },
            },
          },
        },
        // The whole plot must not be removed with the Delete key by accident.
        keyEvents: { deselect: null, delete: null, rotate: null, scale: null },
        styles: {
          selectedPolygonColor: ACCENT,
          selectedPolygonFillOpacity: 0.1,
          selectedPolygonOutlineColor: ACCENT,
          selectedPolygonOutlineWidth: 0,
          selectionPointColor: WHITE,
          selectionPointWidth: 6,
          selectionPointOutlineColor: ACCENT,
          selectionPointOutlineWidth: 2.5,
          midPointColor: ACCENT,
          midPointWidth: 3.5,
          midPointOutlineColor: WHITE,
          midPointOutlineWidth: 1.5,
        },
      }),
    ],
  });
}

function isPlotFeature(feature: GeoJSONStoreFeatures): boolean {
  return feature.geometry.type === "Polygon" && feature.properties.mode === "polygon";
}

/** The plot polygon currently held by Terra Draw, if any. */
export function readPlot(draw: TerraDraw): { id: string | number; ring: Ring } | null {
  for (const feature of draw.getSnapshot()) {
    if (!isPlotFeature(feature) || feature.geometry.type !== "Polygon") continue;
    if (feature.id === undefined) continue;
    const ring = openRing(feature.geometry.coordinates[0] ?? []);
    if (ring.length >= 3) return { id: feature.id, ring };
  }
  return null;
}

function round(value: number): number {
  return Math.round(value * 1e9) / 1e9;
}

/** Replaces whatever Terra Draw holds with the given plot (or nothing). */
export function writePlot(draw: TerraDraw, ring: Ring | null): boolean {
  draw.clear();
  if (!ring || ring.length < 3) {
    draw.setMode("select");
    return true;
  }
  const coordinates = closeRing(ring.map(([lon, lat]) => [round(lon), round(lat)]));
  const [result] = draw.addFeatures([
    {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [coordinates] },
      properties: { mode: "polygon" },
    },
  ]);
  if (!result?.valid || result.id === undefined) {
    draw.setMode("select");
    return false;
  }
  draw.selectFeature(result.id);
  return true;
}

export function ringsEqual(a: Ring | null, b: Ring | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i][0] - b[i][0]) > 1e-10 || Math.abs(a[i][1] - b[i][1]) > 1e-10) return false;
  }
  return true;
}
