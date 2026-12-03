import { ShapeUtils, Vector2 } from "three";

import type { LocalPolygon, LocalRing } from "@/lib/api/types";

/** Twice-signed-area / 2: positive when the ring runs counter-clockwise. */
export function signedArea(ring: LocalRing): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum / 2;
}

/** Removes non-finite points, repeated points and a repeated closing vertex. */
export function cleanRing(ring: LocalRing | undefined | null): LocalRing {
  if (!ring) return [];
  const out: LocalRing = [];
  for (const p of ring) {
    if (!p || p.length < 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const last = out[out.length - 1];
    if (last && Math.abs(last[0] - p[0]) < 1e-6 && Math.abs(last[1] - p[1]) < 1e-6) continue;
    out.push([p[0], p[1]]);
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.abs(first[0] - last[0]) < 1e-6 && Math.abs(first[1] - last[1]) < 1e-6) out.pop();
  }
  return out.length >= 3 ? out : [];
}

/** Exterior counter-clockwise, holes clockwise; degenerate rings removed. */
export function normalisePolygon(polygon: LocalPolygon | undefined | null): LocalPolygon {
  if (!polygon || !polygon.length) return [];
  const exterior = cleanRing(polygon[0]);
  if (!exterior.length || Math.abs(signedArea(exterior)) < 1e-6) return [];
  if (signedArea(exterior) < 0) exterior.reverse();
  const rings: LocalPolygon = [exterior];
  for (let i = 1; i < polygon.length; i++) {
    const hole = cleanRing(polygon[i]);
    if (!hole.length || Math.abs(signedArea(hole)) < 1e-6) continue;
    if (signedArea(hole) > 0) hole.reverse();
    rings.push(hole);
  }
  return rings;
}

export interface Triangulation {
  /** Exterior vertices followed by hole vertices. */
  vertices: LocalRing;
  /** Vertex index triples, counter-clockwise seen from above (+z). */
  triangles: number[];
}

/** Triangulates a normalised polygon (holes respected). */
export function triangulate(polygon: LocalPolygon): Triangulation {
  if (!polygon.length) return { vertices: [], triangles: [] };
  const contour = polygon[0].map((p) => new Vector2(p[0], p[1]));
  const holes = polygon.slice(1).map((ring) => ring.map((p) => new Vector2(p[0], p[1])));
  const vertices: LocalRing = polygon.flat();
  let faces: number[][];
  try {
    faces = ShapeUtils.triangulateShape(contour, holes);
  } catch {
    return { vertices, triangles: [] };
  }
  const triangles: number[] = [];
  for (const face of faces) {
    const [i, j, k] = face;
    const a = vertices[i];
    const b = vertices[j];
    const c = vertices[k];
    if (!a || !b || !c) continue;
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(cross) < 1e-9) continue;
    if (cross > 0) triangles.push(i, j, k);
    else triangles.push(i, k, j);
  }
  return { vertices, triangles };
}

export function pointInRing(x: number, y: number, ring: LocalRing): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInPolygon(x: number, y: number, polygon: LocalPolygon): boolean {
  if (!polygon.length || !pointInRing(x, y, polygon[0])) return false;
  for (let i = 1; i < polygon.length; i++) {
    if (pointInRing(x, y, polygon[i])) return false;
  }
  return true;
}

export function ringCentre(ring: LocalRing): [number, number] {
  if (!ring.length) return [0, 0];
  let sx = 0;
  let sy = 0;
  for (const p of ring) {
    sx += p[0];
    sy += p[1];
  }
  return [sx / ring.length, sy / ring.length];
}

export interface Bounds2 {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function ringBounds2(ring: LocalRing): Bounds2 | null {
  if (!ring.length) return null;
  const b: Bounds2 = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of ring) {
    if (p[0] < b.minX) b.minX = p[0];
    if (p[1] < b.minY) b.minY = p[1];
    if (p[0] > b.maxX) b.maxX = p[0];
    if (p[1] > b.maxY) b.maxY = p[1];
  }
  return b;
}

/**
 * True when most of a footprint lies inside the plot: its centre is inside,
 * or at least half of its corners are. Used to spot existing structures on
 * the site so the proposal is not drawn through them.
 */
export function isMostlyInside(footprint: LocalRing, plot: LocalPolygon): boolean {
  if (!footprint.length || !plot.length) return false;
  const bounds = ringBounds2(plot[0]);
  const own = ringBounds2(footprint);
  if (!bounds || !own) return false;
  if (
    own.maxX < bounds.minX ||
    own.minX > bounds.maxX ||
    own.maxY < bounds.minY ||
    own.minY > bounds.maxY
  ) {
    return false;
  }
  const [cx, cy] = ringCentre(footprint);
  let inside = 0;
  for (const p of footprint) {
    if (pointInPolygon(p[0], p[1], plot)) inside++;
  }
  if (inside * 2 > footprint.length) return true;
  return pointInPolygon(cx, cy, plot) && inside * 3 >= footprint.length;
}
