import kinks from "@turf/kinks";
import { polygon as turfPolygon } from "@turf/helpers";

import type { PolygonGeometry } from "@/lib/api/types";
import { lonLatToUtm47 } from "@/lib/geo/utm";

/** [lon, lat] */
export type Position = [number, number];
/** Exterior ring without the repeated closing vertex. */
export type Ring = Position[];

const SAME_VERTEX_DEG = 1e-9;

export function samePosition(a: Position, b: Position, tolerance = SAME_VERTEX_DEG): boolean {
  return Math.abs(a[0] - b[0]) <= tolerance && Math.abs(a[1] - b[1]) <= tolerance;
}

/** Drops a repeated closing vertex and consecutive duplicates. */
export function openRing(coords: readonly (readonly number[])[]): Ring {
  const ring: Ring = [];
  for (const c of coords) {
    if (c.length < 2 || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const p: Position = [c[0], c[1]];
    if (ring.length && samePosition(ring[ring.length - 1], p)) continue;
    ring.push(p);
  }
  if (ring.length > 1 && samePosition(ring[0], ring[ring.length - 1])) ring.pop();
  return ring;
}

export function closeRing(ring: Ring): Position[] {
  if (!ring.length) return [];
  return [...ring, ring[0]];
}

export function toPolygonGeometry(ring: Ring): PolygonGeometry {
  return { type: "Polygon", coordinates: [closeRing(ring)] };
}

export interface RingEdge {
  /** Edge i runs from vertex i to vertex i+1, wrapping at the end. */
  index: number;
  a: Position;
  b: Position;
}

export function ringEdges(ring: Ring): RingEdge[] {
  const n = ring.length;
  if (n < 2) return [];
  return ring.map((a, index) => ({ index, a, b: ring[(index + 1) % n] }));
}

/** Edge length in metres on the UTM grid (matches the backend to the millimetre). */
export function edgeLengthM(edge: RingEdge): number {
  const [ax, ay] = lonLatToUtm47(edge.a[0], edge.a[1]);
  const [bx, by] = lonLatToUtm47(edge.b[0], edge.b[1]);
  return Math.hypot(bx - ax, by - ay);
}

/** Area-weighted centroid; falls back to the vertex mean for degenerate rings. */
export function ringCentroid(ring: Ring): Position | null {
  const n = ring.length;
  if (!n) return null;
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  const [x0, y0] = ring[0];
  for (let i = 0; i < n; i++) {
    const ax = ring[i][0] - x0;
    const ay = ring[i][1] - y0;
    const bx = ring[(i + 1) % n][0] - x0;
    const by = ring[(i + 1) % n][1] - y0;
    const cross = ax * by - bx * ay;
    area2 += cross;
    cx += (ax + bx) * cross;
    cy += (ay + by) * cross;
  }
  if (Math.abs(area2) < 1e-18) {
    const sx = ring.reduce((s, p) => s + p[0], 0) / n;
    const sy = ring.reduce((s, p) => s + p[1], 0) / n;
    return [sx, sy];
  }
  return [x0 + cx / (3 * area2), y0 + cy / (3 * area2)];
}

export function ringBounds(ring: Ring): [number, number, number, number] | null {
  if (!ring.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

export function isSelfIntersecting(ring: Ring): boolean {
  if (ring.length < 4) return false;
  try {
    return kinks(turfPolygon([closeRing(ring)])).features.length > 0;
  } catch {
    return true;
  }
}

export type PlotIssue = "too_few_points" | "self_intersecting" | "degenerate";

export function validateRing(ring: Ring): PlotIssue | null {
  if (ring.length < 3) return "too_few_points";
  if (isSelfIntersecting(ring)) return "self_intersecting";
  let area2 = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  // ~0.01 m² at Bangkok's latitude.
  if (Math.abs(area2) < 2e-12) return "degenerate";
  return null;
}

export const PLOT_ISSUE_TEXT: Record<PlotIssue, string> = {
  too_few_points: "A plot needs at least three corners.",
  self_intersecting:
    "The plot outline crosses itself. Move a corner so that no two sides cross.",
  degenerate: "The plot has no area. Spread the corners apart.",
};

/**
 * Carries "this edge faces the road" marks across an edit that changed the
 * number of vertices (a corner inserted or removed), by matching vertices
 * that did not move.
 *
 * - an edge that still joins the same two corners keeps its mark;
 * - an edge split by a new corner passes its mark to both halves;
 * - an edge created by removing corners is marked only if every edge it
 *   replaces was marked.
 */
export function remapEdgeIndices(
  oldRing: Ring,
  newRing: Ring,
  edgeIndices: readonly number[],
): number[] {
  const oldN = oldRing.length;
  const newN = newRing.length;
  if (!edgeIndices.length || newN < 3) return [];
  if (oldN === newN) return edgeIndices.filter((i) => i >= 0 && i < newN);

  const marked = new Set(edgeIndices);
  const oldIndexOf = newRing.map((p) => oldRing.findIndex((q) => samePosition(p, q)));
  const result: number[] = [];

  for (let j = 0; j < newN; j++) {
    const start = oldIndexOf[j];
    const end = oldIndexOf[(j + 1) % newN];
    let keep = false;
    if (start >= 0 && end >= 0) {
      keep = true;
      let steps = 0;
      for (let i = start; i !== end; i = (i + 1) % oldN) {
        if (!marked.has(i) || ++steps > oldN) {
          keep = false;
          break;
        }
      }
      if (start === end) keep = false;
    } else if (start >= 0) {
      keep = marked.has(start);
    } else if (end >= 0) {
      keep = marked.has((end - 1 + oldN) % oldN);
    }
    if (keep) result.push(j);
  }
  return result;
}
