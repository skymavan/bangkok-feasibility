"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import {
  AttributionControl,
  Map as MapLibreMap,
  type MapLayerMouseEvent,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { TerraDraw } from "terra-draw";

import { type Ring, ringBounds } from "@/lib/plot";
import { DEMO_CENTER, useAppStore } from "@/lib/store";

import { createDraw, readPlot, ringsEqual, writePlot } from "./draw";
import {
  LAYER,
  SRC,
  ZONE_LAYERS,
  addOverlayLayers,
  edgeFeatures,
  footprintFeatures,
  roadFeatures,
  setData,
  stationRingFeatures,
  zoneFeatures,
} from "./layers";
import { MapControls } from "./map-controls";
import { SATELLITE_LAYER, loadBaseStyle } from "./style";

// See scripts/copy-maplibre-worker.mjs.
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

interface MapHandle {
  map: MapLibreMap;
  draw: TerraDraw;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function stationElement(name: string, line: string, operational: boolean): HTMLElement {
  const el = document.createElement("div");
  el.className = "station-marker";
  if (!operational) el.dataset.planned = "true";
  const dot = document.createElement("span");
  dot.className = "station-marker-dot";
  const label = document.createElement("span");
  label.className = "station-marker-label";
  label.textContent = operational ? name : `${name} (planned)`;
  label.title = line;
  el.append(dot, label);
  return el;
}

function fitToRing(map: MapLibreMap, ring: Ring): void {
  const bounds = ringBounds(ring);
  if (!bounds) return;
  const size = Math.min(map.getContainer().clientWidth, map.getContainer().clientHeight);
  if (size < 40) return; // the map pane is hidden; leave the camera alone
  const padding = Math.max(24, Math.min(140, size * 0.28));
  map.fitBounds(
    [
      [bounds[0], bounds[1]],
      [bounds[2], bounds[3]],
    ],
    { padding, maxZoom: 19, duration: 500 },
  );
}

export default function MapView() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<MapHandle | null>(null);
  /** True while the editor is being rewritten from the store, so its events are not echoed back. */
  const syncingRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [hasStreets, setHasStreets] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);

  // ---------------------------------------------------------------- set-up
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const abort = new AbortController();
    let map: MapLibreMap | null = null;
    let draw: TerraDraw | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let liveTimer: ReturnType<typeof setTimeout> | null = null;
    let createdAt = 0;
    const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 10 });

    const store = () => useAppStore.getState();

    const onDrawChange = () => {
      if (syncingRef.current || !draw || draw.getMode() !== "select") return;
      const current = readPlot(draw);
      if (!current) return;
      if (ringsEqual(current.ring, store().plot)) return;
      store().setPlotFromMap(current.ring, { live: true, created: false });
      // Safety net: some edits (removing a corner) may not emit "finish".
      if (liveTimer) clearTimeout(liveTimer);
      liveTimer = setTimeout(() => store().setLiveEdit(false), 350);
    };

    const onDrawFinish = (id: string | number, context: { action: string }) => {
      if (syncingRef.current || !draw) return;
      const current = readPlot(draw);
      if (liveTimer) clearTimeout(liveTimer);
      if (!current) return;
      if (context.action === "draw") {
        createdAt = performance.now();
        store().setPlotFromMap(current.ring, { live: false, created: true });
        try {
          draw.selectFeature(id);
        } catch {
          draw.setMode("select");
        }
        return;
      }
      if (ringsEqual(current.ring, store().plot)) {
        store().setLiveEdit(false);
      } else {
        store().setPlotFromMap(current.ring, { live: false, created: false });
      }
    };

    const onEdgeClick = (event: MapLayerMouseEvent) => {
      const state = store();
      if (state.drawMode !== "editing" || !state.plot || !map) return;
      if (performance.now() - createdAt < 400) return;
      const feature = event.features?.[0];
      const index = Number(feature?.properties?.index);
      if (!Number.isInteger(index)) return;
      // Clicks on a corner or a midpoint handle belong to the editor.
      const ring = state.plot;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const pa = map.project(a);
        const pm = map.project([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        const near = (p: { x: number; y: number }) =>
          Math.hypot(p.x - event.point.x, p.y - event.point.y) < 11;
        if (near(pa) || near(pm)) return;
      }
      state.toggleEdge(index);
    };

    const onEdgeMove = (event: MapLayerMouseEvent) => {
      if (store().drawMode !== "editing") return;
      const index = Number(event.features?.[0]?.properties?.index);
      store().setHoveredEdge(Number.isInteger(index) ? index : null);
    };
    const onEdgeLeave = () => store().setHoveredEdge(null);

    const onRoadMove = (event: MapLayerMouseEvent) => {
      if (!map || store().drawMode === "drawing") return;
      const props = event.features?.[0]?.properties as
        | { name?: string; row?: number; surface?: number }
        | undefined;
      if (!props) return;
      const name = props.name ? escapeHtml(String(props.name)) : "Unnamed road";
      const width =
        typeof props.row === "number"
          ? `Right-of-way ${props.row} m (BMA register)`
          : typeof props.surface === "number"
            ? `Surface about ${props.surface} m · right-of-way not registered`
            : "Width not registered";
      popup
        .setLngLat(event.lngLat)
        .setHTML(`<div class="map-tip"><strong>${name}</strong><span>${width}</span></div>`)
        .addTo(map);
    };
    const onRoadLeave = () => popup.remove();

    const onMoveEnd = () => {
      if (!map) return;
      const centre = map.getCenter();
      store().setMapCentre({ lon: centre.lng, lat: centre.lat });
    };

    (async () => {
      const base = await loadBaseStyle(store().basemap === "satellite", abort.signal);
      if (abort.signal.aborted) return;
      setHasStreets(base.hasStreets);
      const centre = store().meta?.demo_center ?? DEMO_CENTER;
      try {
        map = new MapLibreMap({
          container,
          style: base.style,
          center: [centre.lon, centre.lat],
          zoom: 17,
          maxZoom: 21,
          minZoom: 9,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
        });
      } catch {
        setMapError("The map could not start (WebGL is not available in this browser).");
        return;
      }
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      map.addControl(new AttributionControl({ compact: true }), "bottom-right");
      map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");

      const activeMap = map;
      // The street style names a few icons its sprite does not carry; give them a blank image.
      activeMap.on("styleimagemissing", (event) => {
        if (!activeMap.hasImage(event.id)) {
          activeMap.addImage(event.id, { width: 1, height: 1, data: new Uint8Array(4) });
        }
      });
      activeMap.on("load", () => {
        if (abort.signal.aborted) return;
        addOverlayLayers(activeMap);
        draw = createDraw(activeMap, {
          onInvalidFinish: () =>
            store().setDrawNotice(
              "The outline crosses itself. Close the plot so that no two sides cross.",
            ),
        });
        draw.start();
        draw.on("change", onDrawChange);
        draw.on("finish", onDrawFinish);
        activeMap.on("click", LAYER.edgesHit, onEdgeClick);
        activeMap.on("mousemove", LAYER.edgesHit, onEdgeMove);
        activeMap.on("mouseleave", LAYER.edgesHit, onEdgeLeave);
        activeMap.on("mousemove", LAYER.roadsHit, onRoadMove);
        activeMap.on("mouseleave", LAYER.roadsHit, onRoadLeave);
        activeMap.on("moveend", onMoveEnd);
        // Start with the attribution folded behind its (i) button; the panes are narrow.
        const attribution = container.querySelector(".maplibregl-ctrl-attrib");
        attribution?.classList.remove("maplibregl-compact-show");
        attribution?.removeAttribute("open");
        handleRef.current = { map: activeMap, draw };
        setReady(true);
      });

      resizeObserver = new ResizeObserver(() => activeMap.resize());
      resizeObserver.observe(container);
    })();

    return () => {
      abort.abort();
      if (liveTimer) clearTimeout(liveTimer);
      resizeObserver?.disconnect();
      popup.remove();
      handleRef.current = null;
      setReady(false);
      try {
        draw?.stop();
      } catch {
        // Terra Draw may already be stopped when the style was torn down.
      }
      map?.remove();
    };
  }, []);

  // ------------------------------------------------------------- context
  const context = useAppStore((s) => s.context);
  useEffect(() => {
    const handle = handleRef.current;
    if (!ready || !handle) return;
    setData(handle.map, SRC.zones, zoneFeatures(context));
    setData(handle.map, SRC.roads, roadFeatures(context));
    setData(handle.map, SRC.stationRings, stationRingFeatures(context));
    const markers = (context?.stations ?? [])
      .filter((s) => Number.isFinite(s.geo.lon) && Number.isFinite(s.geo.lat))
      .map((s) =>
        new Marker({ element: stationElement(s.name_th, s.line, s.operational), anchor: "left" })
          .setLngLat([s.geo.lon, s.geo.lat])
          .setOffset([-6, 0])
          .addTo(handle.map),
      );
    return () => markers.forEach((m) => m.remove());
  }, [ready, context]);

  // ----------------------------------------------------- basemap, zoning
  const basemap = useAppStore((s) => s.basemap);
  const showZoning = useAppStore((s) => s.showZoning);
  useEffect(() => {
    const handle = handleRef.current;
    if (!ready || !handle) return;
    const satellite = basemap === "satellite" || !hasStreets;
    handle.map.setLayoutProperty(SATELLITE_LAYER, "visibility", satellite ? "visible" : "none");
    handle.map.setPaintProperty(LAYER.roads, "line-color", satellite ? "#ffffff" : "#6b6a66");
    for (const id of ZONE_LAYERS) {
      handle.map.setLayoutProperty(id, "visibility", showZoning ? "visible" : "none");
    }
  }, [ready, basemap, showZoning, hasStreets]);

  // ----------------------------------------------------- plot and edges
  const plot = useAppStore((s) => s.plot);
  const frontages = useAppStore((s) => s.frontages);
  const drawMode = useAppStore((s) => s.drawMode);
  const plotRevision = useAppStore((s) => s.plotRevision);
  const hoveredEdge = useAppStore((s) => s.hoveredEdge);

  useEffect(() => {
    const handle = handleRef.current;
    if (!ready || !handle) return;
    setData(handle.map, SRC.edges, edgeFeatures(drawMode === "drawing" ? null : plot, frontages));
  }, [ready, plot, frontages, drawMode]);

  useEffect(() => {
    const handle = handleRef.current;
    if (!ready || !handle || hoveredEdge === null) return;
    const target = { source: SRC.edges, id: hoveredEdge };
    handle.map.setFeatureState(target, { hover: true });
    return () => {
      if (handleRef.current && handle.map.getSource(SRC.edges)) {
        handle.map.setFeatureState(target, { hover: false });
      }
    };
  }, [ready, hoveredEdge, plot]);

  // Programmatic plot changes (sample chosen, plot cleared, drawing started).
  useEffect(() => {
    const handle = handleRef.current;
    if (!ready || !handle) return;
    const state = useAppStore.getState();
    syncingRef.current = true;
    try {
      if (state.drawMode === "drawing") {
        handle.draw.clear();
        handle.draw.setMode("polygon");
        return;
      }
      const held = readPlot(handle.draw);
      if (ringsEqual(held?.ring ?? null, state.plot)) {
        if (handle.draw.getMode() !== "select") handle.draw.setMode("select");
        return;
      }
      if (!writePlot(handle.draw, state.plot)) {
        state.setDrawNotice("This plot outline could not be loaded into the editor.");
      } else if (state.plot) {
        fitToRing(handle.map, state.plot);
      }
    } finally {
      syncingRef.current = false;
    }
  }, [ready, plotRevision, drawMode]);

  // ------------------------------------------------- analysis footprints
  const analysis = useAppStore((s) => s.analysis);
  const selectedEnvelope = useAppStore((s) => s.selectedEnvelope);
  const selectedConcept = useAppStore((s) => s.selectedConcept);
  useEffect(() => {
    const handle = handleRef.current;
    if (!ready || !handle) return;
    const envelope = analysis?.envelopes?.find((e) => e.id === selectedEnvelope);
    const concept = analysis?.concepts?.find((c) => c.id === selectedConcept);
    setData(handle.map, SRC.envelope, footprintFeatures(envelope?.footprint_geo));
    setData(handle.map, SRC.concept, footprintFeatures(concept?.footprint_geo));
  }, [ready, analysis, selectedEnvelope, selectedConcept]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#dfe3df]">
      <div
        ref={containerRef}
        className="h-full w-full"
        data-testid="map-canvas"
        data-ready={ready ? "true" : "false"}
        data-drawing={drawMode === "drawing" ? "true" : "false"}
      />
      <MapControls hasStreets={hasStreets} />
      {mapError ? (
        <div className="absolute inset-0 grid place-items-center bg-background/90 p-8 text-center text-sm text-muted-foreground">
          {mapError}
        </div>
      ) : null}
    </div>
  );
}
