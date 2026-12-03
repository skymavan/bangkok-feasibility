"use client";

import { useMemo } from "react";

import type { LocalPolygon, LonLat } from "@/lib/api/types";
import { frameOffset, makeLocalFrame } from "@/lib/geo/utm";
import { useAppStore } from "@/lib/store";

/** The origin every object in the 3D scene is expressed against. */
export function useSceneOrigin(): LonLat {
  const contextOrigin = useAppStore((s) => s.context?.origin);
  const storeOrigin = useAppStore((s) => s.origin);
  return contextOrigin ?? storeOrigin;
}

/**
 * Where the analysis geometry sits in the scene. The analysis and the
 * surroundings normally share one origin; while a re-anchor is in flight they
 * may differ, and this translation keeps them registered.
 */
export function useAnalysisOffset(): [number, number] {
  const sceneOrigin = useSceneOrigin();
  const analysisOrigin = useAppStore((s) => s.analysis?.site?.origin);
  return useMemo(() => {
    if (!analysisOrigin) return [0, 0];
    const [dx, dy] = frameOffset(analysisOrigin, sceneOrigin);
    return Number.isFinite(dx) && Number.isFinite(dy) ? [dx, dy] : [0, 0];
  }, [analysisOrigin, sceneOrigin]);
}

export interface PlotInScene {
  /** Plot polygon in the scene frame (metres east / north of the scene origin). */
  polygon: LocalPolygon;
  /** True when it comes from the analysis; false when projected on the client for display. */
  fromAnalysis: boolean;
}

/** The plot outline in the scene frame: the backend's when available, else projected locally. */
export function usePlotInScene(): PlotInScene | null {
  const sceneOrigin = useSceneOrigin();
  const sitePlot = useAppStore((s) => s.analysis?.site?.plot_local);
  const [dx, dy] = useAnalysisOffset();
  const plot = useAppStore((s) => s.plot);
  return useMemo(() => {
    if (sitePlot && sitePlot.length && sitePlot[0].length >= 3) {
      return {
        fromAnalysis: true,
        polygon: sitePlot.map((ring) => ring.map((p) => [p[0] + dx, p[1] + dy])),
      };
    }
    if (!plot || plot.length < 3) return null;
    const frame = makeLocalFrame(sceneOrigin);
    const ring = plot.map(([lon, lat]) => frame.toLocal(lon, lat));
    if (ring.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
    return { fromAnalysis: false, polygon: [ring] };
  }, [sitePlot, dx, dy, plot, sceneOrigin]);
}

export interface Focus {
  /** Scene-frame centre (metres east, north). */
  x: number;
  y: number;
  radius: number;
}

export function focusOf(polygon: LocalPolygon | null | undefined): Focus {
  const ring = polygon?.[0];
  if (!ring || !ring.length) return { x: 0, y: 0, radius: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of ring) {
    if (p[0] < minX) minX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] > maxY) maxY = p[1];
  }
  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    radius: Math.hypot(maxX - minX, maxY - minY) / 2,
  };
}
