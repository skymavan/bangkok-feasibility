import circle from "@turf/circle";
import type { Feature, FeatureCollection, Geometry, LineString, Polygon } from "geojson";
import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";

import type { ContextResponse } from "@/lib/api/types";
import { PALETTE } from "@/lib/palette";
import { type Ring, ringEdges } from "@/lib/plot";
import type { FrontageDraft } from "@/lib/request";

import { LABEL_FONT } from "./style";

export const SRC = {
  zones: "ctx-zones",
  roads: "ctx-roads",
  stationRings: "ctx-station-rings",
  envelope: "result-envelope",
  concept: "result-concept",
  edges: "plot-edges",
} as const;

export const LAYER = {
  zonesFill: "ctx-zones-fill",
  zonesLine: "ctx-zones-line",
  zonesLabel: "ctx-zones-label",
  roads: "ctx-roads-line",
  roadsHit: "ctx-roads-hit",
  stationRingFill: "ctx-station-ring-fill",
  stationRingLine: "ctx-station-ring-line",
  envelopeFill: "result-envelope-fill",
  envelopeLine: "result-envelope-line",
  conceptFill: "result-concept-fill",
  conceptLine: "result-concept-line",
  edgesCasing: "plot-edges-casing",
  edges: "plot-edges-line",
  edgesHit: "plot-edges-hit",
  edgesLabel: "plot-edges-label",
} as const;

export const ZONE_LAYERS = [LAYER.zonesFill, LAYER.zonesLine, LAYER.zonesLabel] as const;

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

function collection<G extends Geometry>(features: Feature<G>[]): FeatureCollection<G> {
  return { type: "FeatureCollection", features };
}

export function setData(map: MapLibreMap, source: string, data: FeatureCollection): void {
  const src = map.getSource(source) as GeoJSONSource | undefined;
  if (src) src.setData(data);
}

/** Adds every overlay source and layer. Call once, after the style has loaded. */
export function addOverlayLayers(map: MapLibreMap): void {
  for (const id of Object.values(SRC)) {
    map.addSource(id, { type: "geojson", data: EMPTY });
  }

  map.addLayer({
    id: LAYER.zonesFill,
    type: "fill",
    source: SRC.zones,
    paint: { "fill-color": ["get", "colour"], "fill-opacity": 0.25 },
  });
  map.addLayer({
    id: LAYER.zonesLine,
    type: "line",
    source: SRC.zones,
    paint: { "line-color": ["get", "colour"], "line-width": 1.5, "line-opacity": 0.9 },
  });

  map.addLayer({
    id: LAYER.roads,
    type: "line",
    source: SRC.roads,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#ffffff",
      "line-opacity": 0.75,
      "line-width": ["case", ["has", "row"], 1.6, 1],
      "line-dasharray": [2, 1.5],
    },
  });
  map.addLayer({
    id: LAYER.roadsHit,
    type: "line",
    source: SRC.roads,
    paint: { "line-color": "#000000", "line-opacity": 0, "line-width": 14 },
  });

  map.addLayer({
    id: LAYER.stationRingFill,
    type: "fill",
    source: SRC.stationRings,
    paint: { "fill-color": PALETTE.station, "fill-opacity": 0.05 },
  });
  map.addLayer({
    id: LAYER.stationRingLine,
    type: "line",
    source: SRC.stationRings,
    paint: {
      "line-color": PALETTE.station,
      "line-width": 1.5,
      "line-dasharray": [3, 2],
      "line-opacity": ["case", ["get", "operational"], 0.95, 0.55],
    },
  });

  map.addLayer({
    id: LAYER.zonesLabel,
    type: "symbol",
    source: SRC.zones,
    layout: {
      "text-field": ["get", "label"],
      "text-font": LABEL_FONT,
      "text-size": 12,
      "text-padding": 24,
    },
    paint: {
      "text-color": "#3b3a36",
      "text-halo-color": "rgba(255,255,255,0.9)",
      "text-halo-width": 1.6,
    },
  });

  map.addLayer({
    id: LAYER.envelopeFill,
    type: "fill",
    source: SRC.envelope,
    paint: { "fill-color": PALETTE.envelope, "fill-opacity": 0.3 },
  });
  map.addLayer({
    id: LAYER.envelopeLine,
    type: "line",
    source: SRC.envelope,
    paint: { "line-color": "#ffffff", "line-width": 1.5, "line-dasharray": [2, 2] },
  });
  map.addLayer({
    id: LAYER.conceptFill,
    type: "fill",
    source: SRC.concept,
    paint: { "fill-color": PALETTE.accent, "fill-opacity": 0.38 },
  });
  map.addLayer({
    id: LAYER.conceptLine,
    type: "line",
    source: SRC.concept,
    paint: { "line-color": "#ffffff", "line-width": 1.2 },
  });

  const hover: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];
  map.addLayer({
    id: LAYER.edgesCasing,
    type: "line",
    source: SRC.edges,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#ffffff",
      "line-width": ["case", hover, 9, ["==", ["get", "kind"], "road"], 7.5, 5],
      "line-opacity": 0.95,
    },
  });
  map.addLayer({
    id: LAYER.edges,
    type: "line",
    source: SRC.edges,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": [
        "case",
        ["==", ["get", "kind"], "road"],
        ["case", ["==", ["get", "frontage"], 1], PALETTE.roadSecond, PALETTE.road],
        PALETTE.boundary,
      ],
      "line-width": ["case", hover, 6, ["==", ["get", "kind"], "road"], 4.5, 2.5],
    },
  });
  // The same side numbers as the chips in the Road step.
  map.addLayer({
    id: LAYER.edgesLabel,
    type: "symbol",
    source: SRC.edges,
    layout: {
      "symbol-placement": "line-center",
      "text-field": ["to-string", ["+", ["get", "index"], 1]],
      "text-font": LABEL_FONT,
      "text-size": 12,
      "text-rotation-alignment": "viewport",
      "text-keep-upright": true,
      "text-allow-overlap": true,
      "text-ignore-placement": true,
      "text-offset": [0, -1.1],
    },
    paint: {
      "text-color": "#1c1b19",
      "text-halo-color": "#ffffff",
      "text-halo-width": 2,
    },
  });
  map.addLayer({
    id: LAYER.edgesHit,
    type: "line",
    source: SRC.edges,
    paint: { "line-color": "#000000", "line-opacity": 0, "line-width": 18 },
  });
}

export function zoneFeatures(context: ContextResponse | null): FeatureCollection {
  if (!context) return EMPTY;
  const features: Feature[] = [];
  for (const zone of context.zones ?? []) {
    const geometry = zone.geo as unknown as Geometry | null;
    if (!geometry || (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon")) continue;
    features.push({
      type: "Feature",
      geometry,
      properties: {
        colour: /^#[0-9a-fA-F]{3,8}$/.test(zone.colour) ? zone.colour : "#bbbbbb",
        label: zone.subzone ?? zone.code,
      },
    });
  }
  return collection(features);
}

export function roadFeatures(context: ContextResponse | null): FeatureCollection {
  if (!context) return EMPTY;
  const features: Feature<LineString>[] = [];
  for (const road of context.roads ?? []) {
    const coordinates = (road.line_geo ?? []).filter(
      (c) => c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]),
    );
    if (coordinates.length < 2) continue;
    const properties: Record<string, string | number> = {};
    if (road.name_th) properties.name = road.name_th;
    if (typeof road.row_width_m === "number") properties.row = road.row_width_m;
    if (typeof road.surface_width_m === "number") properties.surface = road.surface_width_m;
    features.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates },
      properties,
    });
  }
  return collection(features);
}

export function stationRingFeatures(context: ContextResponse | null): FeatureCollection {
  if (!context) return EMPTY;
  const features: Feature<Polygon>[] = [];
  for (const station of context.stations ?? []) {
    const { lon, lat } = station.geo;
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    features.push(
      circle([lon, lat], 0.5, {
        steps: 96,
        units: "kilometers",
        properties: { operational: station.operational },
      }),
    );
  }
  return collection(features);
}

/** One line feature per plot edge; `id` is the edge index (used for hover state). */
export function edgeFeatures(
  plot: Ring | null,
  frontages: readonly FrontageDraft[],
): FeatureCollection {
  if (!plot || plot.length < 2) return EMPTY;
  const owner = new Map<number, number>();
  frontages.forEach((f, fi) => {
    for (const i of f.edgeIndices) if (!owner.has(i)) owner.set(i, fi);
  });
  const features: Feature<LineString>[] = ringEdges(plot).map((edge) => ({
    type: "Feature",
    id: edge.index,
    geometry: { type: "LineString", coordinates: [edge.a, edge.b] },
    properties: {
      index: edge.index,
      kind: owner.has(edge.index) ? "road" : "boundary",
      frontage: owner.get(edge.index) ?? -1,
    },
  }));
  return collection(features);
}

/** Wraps an API footprint (Polygon / MultiPolygon GeoJSON) for a map source. */
export function footprintFeatures(geo: unknown): FeatureCollection {
  if (typeof geo !== "object" || geo === null) return EMPTY;
  const geometry = geo as Geometry;
  if (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon") return EMPTY;
  if (!Array.isArray(geometry.coordinates) || !geometry.coordinates.length) return EMPTY;
  return collection([{ type: "Feature", geometry, properties: {} }]);
}
