import type {
  AnalysisOptions,
  AnalyzeRequest,
  BuildingType,
  Frontage,
  LonLat,
} from "@/lib/api/types";
import { type Ring, toPolygonGeometry } from "@/lib/plot";

export interface FrontageDraft {
  id: string;
  edgeIndices: number[];
  widthM: number;
  widthSource: "bma_register" | "user";
  roadName: string | null;
  /** BMA register id of the road the width was taken from, if any. */
  roadId: number | null;
}

export const ROAD_WIDTH_MIN = 3;
export const ROAD_WIDTH_MAX = 60;
export const ROAD_WIDTH_STEP = 0.5;
export const DEFAULT_ROAD_WIDTH = 6;
/** What the API accepts; wider than the slider because register widths are used as listed. */
export const API_ROAD_WIDTH_MIN = 0.5;
export const API_ROAD_WIDTH_MAX = 120;
export const MAX_FRONTAGES = 2;

export const DEFAULT_OPTIONS: AnalysisOptions = {
  floor_to_floor_m: 3.2,
  avg_unit_area_m2: 35,
  count_parking_in_far: true,
  conflict_policy: "stricter",
  road_continuity_confirmed: false,
  include_planned_stations: false,
  station_override: null,
  zone_override: null,
};

export const OPTION_LIMITS = {
  floor_to_floor_m: { min: 2.6, max: 6, step: 0.1 },
  avg_unit_area_m2: { min: 20, max: 400, step: 1 },
} as const;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function snapRoadWidth(value: number): number {
  const clamped = clamp(value, ROAD_WIDTH_MIN, ROAD_WIDTH_MAX);
  return Math.round(clamped / ROAD_WIDTH_STEP) * ROAD_WIDTH_STEP;
}

/**
 * Marked sides that the road register does not place along the chosen road
 * (the API suggests the sides within reach of the road and roughly parallel to it).
 */
export function sidesOffRoad(
  edgeIndices: readonly number[],
  candidate: { suggested_edge_indices: readonly number[] } | null,
): number[] {
  if (!candidate) return [];
  return edgeIndices.filter((i) => !candidate.suggested_edge_indices.includes(i));
}

/** Frontages as the API accepts them: valid, de-duplicated edges; at most two roads. */
export function toApiFrontages(drafts: readonly FrontageDraft[], vertexCount: number): Frontage[] {
  const used = new Set<number>();
  const out: Frontage[] = [];
  for (const draft of drafts) {
    if (out.length >= MAX_FRONTAGES) break;
    const edges: number[] = [];
    for (const i of draft.edgeIndices) {
      if (!Number.isInteger(i) || i < 0 || i >= vertexCount || used.has(i)) continue;
      used.add(i);
      edges.push(i);
    }
    if (!edges.length) continue;
    edges.sort((a, b) => a - b);
    out.push({
      edge_indices: edges,
      road_width_m: clamp(draft.widthM, API_ROAD_WIDTH_MIN, API_ROAD_WIDTH_MAX),
      road_name: draft.roadName,
      width_source: draft.widthSource,
      is_public: true,
    });
  }
  return out;
}

export interface AnalyzeInputs {
  plot: Ring;
  frontages: readonly FrontageDraft[];
  buildingType: BuildingType;
  options: AnalysisOptions;
  origin: LonLat | null;
}

export function buildAnalyzeRequest(inputs: AnalyzeInputs): AnalyzeRequest {
  const { plot, frontages, buildingType, options, origin } = inputs;
  return {
    plot: toPolygonGeometry(plot),
    frontages: toApiFrontages(frontages, plot.length),
    building_type: buildingType,
    origin: origin ? { lon: origin.lon, lat: origin.lat } : null,
    options: {
      ...options,
      floor_to_floor_m: clamp(
        options.floor_to_floor_m,
        OPTION_LIMITS.floor_to_floor_m.min,
        OPTION_LIMITS.floor_to_floor_m.max,
      ),
      avg_unit_area_m2: clamp(
        options.avg_unit_area_m2,
        OPTION_LIMITS.avg_unit_area_m2.min,
        OPTION_LIMITS.avg_unit_area_m2.max,
      ),
    },
  };
}
