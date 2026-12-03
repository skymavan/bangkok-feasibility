"use client";

import { useEffect, useMemo, useRef } from "react";

import { ApiError, apiGet, apiPost, isAbortError } from "@/lib/api/client";
import type { AnalyzeRequest, AnalyzeResponse, LonLat } from "@/lib/api/types";
import { groundDistance } from "@/lib/geo/utm";
import { ringCentroid, toPolygonGeometry } from "@/lib/plot";
import { buildAnalyzeRequest } from "@/lib/request";
import { LatestRequestScheduler } from "@/lib/scheduler";
import { useAppStore } from "@/lib/store";

/** Re-anchor the 3D scene when the plot is this far from the context centre. */
const REANCHOR_PLOT_M = 120;
/** Before a plot exists the scene follows the map, more lazily. */
const REANCHOR_MAP_M = 220;
const CONTEXT_RADIUS_M = 450;
const COVERAGE = { minLon: 100.2, maxLon: 101.0, minLat: 13.4, maxLat: 14.1 };

function inCoverage(p: LonLat): boolean {
  return (
    p.lon >= COVERAGE.minLon &&
    p.lon <= COVERAGE.maxLon &&
    p.lat >= COVERAGE.minLat &&
    p.lat <= COVERAGE.maxLat
  );
}

function round6(p: LonLat): LonLat {
  return { lon: Math.round(p.lon * 1e6) / 1e6, lat: Math.round(p.lat * 1e6) / 1e6 };
}

function noteFailure(error: unknown): string {
  const store = useAppStore.getState();
  if (error instanceof ApiError) {
    if (error.kind === "network") store.setApi("down", error.message);
    return error.message;
  }
  return "Something went wrong while talking to the analysis service.";
}

function noteSuccess(): void {
  useAppStore.getState().setApi("ok");
}

function useMeta(): void {
  const retryNonce = useAppStore((s) => s.retryNonce);
  useEffect(() => {
    const controller = new AbortController();
    apiGet("/api/meta", undefined, controller.signal).then(
      (meta) => {
        useAppStore.getState().setMeta(meta);
        noteSuccess();
      },
      (error: unknown) => {
        if (!isAbortError(error)) noteFailure(error);
      },
    );
    return () => controller.abort();
  }, [retryNonce]);
}

function useSceneOrigin(): void {
  const plot = useAppStore((s) => s.plot);
  const liveEdit = useAppStore((s) => s.liveEdit);
  const mapCentre = useAppStore((s) => s.mapCentre);
  const origin = useAppStore((s) => s.origin);
  useEffect(() => {
    if (liveEdit) return;
    const centroid = plot ? ringCentroid(plot) : null;
    const target: LonLat = centroid ? { lon: centroid[0], lat: centroid[1] } : mapCentre;
    const limit = centroid ? REANCHOR_PLOT_M : REANCHOR_MAP_M;
    const distance = groundDistance(target, origin);
    if (!Number.isFinite(distance) || distance > limit) {
      useAppStore.getState().setOrigin(round6(target));
    }
  }, [plot, liveEdit, mapCentre, origin]);
}

function useContextData(): void {
  const origin = useAppStore((s) => s.origin);
  const retryNonce = useAppStore((s) => s.retryNonce);
  useEffect(() => {
    const store = useAppStore.getState();
    if (!inCoverage(origin)) {
      store.setContextStatus(
        "error",
        "This location is outside the Bangkok data area, so surroundings and zoning are not shown.",
      );
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      useAppStore.getState().setContextStatus("loading");
      apiGet(
        "/api/context",
        {
          lon: origin.lon,
          lat: origin.lat,
          radius: CONTEXT_RADIUS_M,
          origin_lon: origin.lon,
          origin_lat: origin.lat,
        },
        controller.signal,
      ).then(
        (context) => {
          useAppStore.getState().setContext(context);
          noteSuccess();
        },
        (error: unknown) => {
          if (isAbortError(error)) return;
          useAppStore.getState().setContextStatus("error", noteFailure(error));
        },
      );
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [origin, retryNonce]);
}

/** Road candidates and the zone at the plot, refreshed when an edit settles. */
function usePlotLookups(): void {
  const plot = useAppStore((s) => s.plot);
  const plotIssue = useAppStore((s) => s.plotIssue);
  const liveEdit = useAppStore((s) => s.liveEdit);
  const retryNonce = useAppStore((s) => s.retryNonce);
  useEffect(() => {
    if (!plot || plotIssue || liveEdit) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const store = useAppStore.getState();
      store.setCandidatesStatus("loading");
      apiPost("/api/roads/suggest", { plot: toPolygonGeometry(plot) }, controller.signal).then(
        (result) => {
          useAppStore.getState().setCandidates(result.candidates ?? [], result.note ?? null);
          noteSuccess();
        },
        (error: unknown) => {
          if (isAbortError(error)) return;
          noteFailure(error);
          useAppStore.getState().setCandidates([], null, false);
          useAppStore.getState().setCandidatesStatus("error");
        },
      );
      const centroid = ringCentroid(plot);
      if (centroid && inCoverage({ lon: centroid[0], lat: centroid[1] })) {
        apiGet("/api/zone", { lon: centroid[0], lat: centroid[1] }, controller.signal).then(
          (lookup) => useAppStore.getState().setZoneLookup(lookup),
          (error: unknown) => {
            if (!isAbortError(error)) noteFailure(error);
          },
        );
      } else {
        store.setZoneLookup(null);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [plot, plotIssue, liveEdit, retryNonce]);
}

function useAnalysis(): void {
  const plot = useAppStore((s) => s.plot);
  const plotIssue = useAppStore((s) => s.plotIssue);
  const frontages = useAppStore((s) => s.frontages);
  const buildingType = useAppStore((s) => s.buildingType);
  const options = useAppStore((s) => s.options);
  const origin = useAppStore((s) => s.origin);
  const liveEdit = useAppStore((s) => s.liveEdit);
  const retryNonce = useAppStore((s) => s.retryNonce);

  const schedulerRef = useRef<LatestRequestScheduler<AnalyzeRequest, AnalyzeResponse> | null>(null);
  const lastKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const scheduler = new LatestRequestScheduler<AnalyzeRequest, AnalyzeResponse>({
      run: (request, signal) => apiPost("/api/analyze", request, signal),
      onStart: () => useAppStore.getState().setAnalysisStatus("loading"),
      onResult: (result) => {
        noteSuccess();
        useAppStore.getState().setAnalysis(result);
      },
      onError: (error) => {
        if (isAbortError(error)) return;
        useAppStore.getState().setAnalysisStatus("error", noteFailure(error));
      },
    });
    schedulerRef.current = scheduler;
    return () => {
      scheduler.dispose();
      schedulerRef.current = null;
      lastKeyRef.current = null;
    };
  }, []);

  const request = useMemo(
    () =>
      plot && !plotIssue
        ? buildAnalyzeRequest({ plot, frontages, buildingType, options, origin })
        : null,
    [plot, plotIssue, frontages, buildingType, options, origin],
  );

  useEffect(() => {
    const scheduler = schedulerRef.current;
    if (!scheduler) return;
    if (!request) {
      scheduler.cancel();
      lastKeyRef.current = null;
      useAppStore.getState().setAnalysisStatus("idle");
      return;
    }
    const key = `${retryNonce}:${JSON.stringify(request)}`;
    if (key === lastKeyRef.current) return;
    lastKeyRef.current = key;
    scheduler.submit(request, liveEdit ? "live" : "settled");
  }, [request, liveEdit, retryNonce]);
}

/** Wires the store to the backend. Mount once. */
export function useEngine(): void {
  useMeta();
  useSceneOrigin();
  useContextData();
  usePlotLookups();
  useAnalysis();
}
