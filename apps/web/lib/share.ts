/**
 * A study (plot, roads, building type, assumptions) packed into the URL hash so
 * it survives a reload and can be sent as a link. Only inputs travel; every
 * figure is recomputed by the backend when the link is opened.
 *
 * The hash is untrusted input. Anything structurally wrong yields null; numbers
 * are held to the ranges the API accepts. A road width is not snapped to the
 * slider's half-metre step: register widths such as 6.2 m must come back as
 * they were, or the figures would change on reload.
 */

import type { AnalysisOptions, BuildingType } from "@/lib/api/types";
import { type Position, type Ring, validateRing } from "@/lib/plot";
import {
  API_ROAD_WIDTH_MAX,
  API_ROAD_WIDTH_MIN,
  DEFAULT_OPTIONS,
  MAX_FRONTAGES,
  OPTION_LIMITS,
  clamp,
} from "@/lib/request";

export interface SharedFrontage {
  edgeIndices: number[];
  widthM: number;
  roadName: string | null;
}

export interface SharedStudy {
  plot: Ring;
  frontages: SharedFrontage[];
  buildingType: BuildingType;
  options: AnalysisOptions;
}

const VERSION = 1;
const KEY = "s=";
const MAX_HASH_CHARS = 12_000;
const MAX_VERTICES = 200;
const MAX_NAME_CHARS = 120;
const TYPE_CODE: Record<BuildingType, string> = { condominium: "c", detached_house: "h" };

/**
 * Options that never travel in a link: a zone override is a debugging aid, and
 * "road continuity confirmed on site" is a statement by one person that must
 * not arrive ticked, and reported as verified, for whoever opens the link.
 */
const LOCAL_ONLY = ["zone_override", "road_continuity_confirmed"] as const;
type SharedOptionKey = Exclude<keyof AnalysisOptions, (typeof LOCAL_ONLY)[number]>;
const OPTION_KEYS = (Object.keys(DEFAULT_OPTIONS) as (keyof AnalysisOptions)[]).filter(
  (k): k is SharedOptionKey => !(LOCAL_ONLY as readonly string[]).includes(k),
);

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(encoded: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  try {
    const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function round7(value: number): number {
  return Math.round(value * 1e7) / 1e7;
}

/** The hash content, without the leading "#". */
export function encodeShare(study: SharedStudy): string {
  const options: Partial<Record<SharedOptionKey, unknown>> = {};
  for (const key of OPTION_KEYS) {
    if (study.options[key] !== DEFAULT_OPTIONS[key]) options[key] = study.options[key];
  }
  const payload = {
    v: VERSION,
    p: study.plot.map(([lon, lat]) => [round7(lon), round7(lat)]),
    r: study.frontages.map((f) => ({
      e: f.edgeIndices,
      w: f.widthM,
      ...(f.roadName ? { n: f.roadName } : {}),
    })),
    t: TYPE_CODE[study.buildingType],
    o: options,
  };
  return KEY + toBase64Url(JSON.stringify(payload));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRing(value: unknown): Ring | null {
  if (!Array.isArray(value) || value.length < 3 || value.length > MAX_VERTICES) return null;
  const ring: Ring = [];
  for (const point of value) {
    if (!Array.isArray(point) || point.length !== 2) return null;
    const [lon, lat] = point as unknown[];
    if (typeof lon !== "number" || typeof lat !== "number") return null;
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
    if (lon < -180 || lon > 180 || lat < -90 || lat > 90) return null;
    ring.push([lon, lat] as Position);
  }
  return validateRing(ring) === null ? ring : null;
}

function readFrontages(value: unknown, vertexCount: number): SharedFrontage[] | null {
  if (!Array.isArray(value)) return null;
  const used = new Set<number>();
  const out: SharedFrontage[] = [];
  for (const entry of value.slice(0, MAX_FRONTAGES)) {
    if (!isRecord(entry) || !Array.isArray(entry.e) || typeof entry.w !== "number") return null;
    if (!Number.isFinite(entry.w)) return null;
    const edges: number[] = [];
    for (const i of entry.e as unknown[]) {
      if (typeof i !== "number" || !Number.isInteger(i) || i < 0 || i >= vertexCount) continue;
      if (used.has(i)) continue;
      used.add(i);
      edges.push(i);
    }
    edges.sort((a, b) => a - b);
    const name = typeof entry.n === "string" ? entry.n.trim().slice(0, MAX_NAME_CHARS) : "";
    const widthM = clamp(entry.w, API_ROAD_WIDTH_MIN, API_ROAD_WIDTH_MAX);
    out.push({ edgeIndices: edges, widthM, roadName: name || null });
  }
  return out;
}

function readOptions(value: unknown): AnalysisOptions {
  const options: AnalysisOptions = { ...DEFAULT_OPTIONS };
  if (!isRecord(value)) return options;
  const { floor_to_floor_m: f2f, avg_unit_area_m2: unit } = OPTION_LIMITS;
  if (typeof value.floor_to_floor_m === "number") {
    options.floor_to_floor_m = clamp(value.floor_to_floor_m, f2f.min, f2f.max);
  }
  if (typeof value.avg_unit_area_m2 === "number") {
    options.avg_unit_area_m2 = clamp(value.avg_unit_area_m2, unit.min, unit.max);
  }
  for (const key of ["count_parking_in_far", "include_planned_stations"] as const) {
    if (typeof value[key] === "boolean") options[key] = value[key];
  }
  if (value.conflict_policy === "stricter" || value.conflict_policy === "bma_ordinance") {
    options.conflict_policy = value.conflict_policy;
  }
  if (typeof value.station_override === "boolean" || value.station_override === null) {
    options.station_override = value.station_override;
  }
  return options;
}

/** Reads `location.hash` (with or without the "#"). Null unless it holds a valid study. */
export function decodeShare(hash: string): SharedStudy | null {
  const body = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!body.startsWith(KEY) || body.length > MAX_HASH_CHARS) return null;
  const json = fromBase64Url(body.slice(KEY.length));
  if (json === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRecord(data) || data.v !== VERSION) return null;

  const buildingType = (Object.keys(TYPE_CODE) as BuildingType[]).find(
    (type) => TYPE_CODE[type] === data.t,
  );
  if (!buildingType) return null;
  const plot = readRing(data.p);
  if (!plot) return null;
  const frontages = readFrontages(data.r, plot.length);
  if (!frontages) return null;

  return { plot, frontages, buildingType, options: readOptions(data.o) };
}

/** The shareable part of the app state. */
export function studyOf(state: {
  plot: Ring;
  frontages: readonly { edgeIndices: number[]; widthM: number; roadName: string | null }[];
  buildingType: BuildingType;
  options: AnalysisOptions;
}): SharedStudy {
  return {
    plot: state.plot,
    frontages: state.frontages.map((f) => ({
      edgeIndices: [...f.edgeIndices],
      widthM: f.widthM,
      roadName: f.roadName,
    })),
    buildingType: state.buildingType,
    options: state.options,
  };
}
