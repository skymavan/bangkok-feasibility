import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

export const LIBERTY_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const SATELLITE_TILES =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

export const SATELLITE_SOURCE = "satellite";
export const SATELLITE_LAYER = "satellite";
export const LABEL_FONT = ["Noto Sans Regular"];

export interface BaseStyle {
  style: StyleSpecification;
  /** False when the vector street style could not be loaded. */
  hasStreets: boolean;
}

const satelliteSource: StyleSpecification["sources"][string] = {
  type: "raster",
  tiles: [SATELLITE_TILES],
  tileSize: 256,
  maxzoom: 19,
  attribution: "Esri, Vantor",
};

function satelliteLayer(visible: boolean): LayerSpecification {
  return {
    id: SATELLITE_LAYER,
    type: "raster",
    source: SATELLITE_SOURCE,
    layout: { visibility: visible ? "visible" : "none" },
    paint: { "raster-fade-duration": 150 },
  };
}

function fallbackStyle(satelliteVisible: boolean): StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    sources: { [SATELLITE_SOURCE]: satelliteSource },
    layers: [
      { id: "background", type: "background", paint: { "background-color": "#eceae4" } },
      satelliteLayer(satelliteVisible),
    ],
  };
}

function isStyle(value: unknown): value is StyleSpecification {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { version?: unknown }).version === 8 &&
    Array.isArray((value as { layers?: unknown }).layers) &&
    typeof (value as { sources?: unknown }).sources === "object"
  );
}

/**
 * One style holding both basemaps: the vector street style with a satellite
 * raster layer slotted in beneath its labels. Switching basemap is then a
 * visibility toggle, so overlays and the drawn plot are never torn down.
 */
export async function loadBaseStyle(
  satelliteVisible: boolean,
  signal?: AbortSignal,
): Promise<BaseStyle> {
  try {
    const timeout = AbortSignal.timeout(7000);
    const response = await fetch(LIBERTY_STYLE_URL, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error(`style HTTP ${response.status}`);
    const json: unknown = await response.json();
    if (!isStyle(json)) throw new Error("unexpected style document");
    // Highway-shield layers are irrelevant here and their filters warn on every tile.
    const layers = json.layers.filter((layer) => !/shield/i.test(layer.id));
    const firstSymbol = layers.findIndex((layer) => layer.type === "symbol");
    const at = firstSymbol === -1 ? layers.length : firstSymbol;
    layers.splice(at, 0, satelliteLayer(satelliteVisible));
    return {
      hasStreets: true,
      style: {
        ...json,
        glyphs: json.glyphs ?? GLYPHS_URL,
        sources: { ...json.sources, [SATELLITE_SOURCE]: satelliteSource },
        layers,
      },
    };
  } catch {
    return { hasStreets: false, style: fallbackStyle(true) };
  }
}
