import type { LocalMultiPolygon, LocalPolygon, Mesh } from "@/lib/api/types";

import { localPositionsToThree, writeLocalPoint } from "./coords";
import { cleanRing, normalisePolygon, triangulate } from "./polygon";

export type RGB = [number, number, number];

export interface GeometryData {
  /** three.js axis order. */
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  colors?: Float32Array;
}

export interface IndexRange {
  start: number;
  count: number;
}

export interface Prism {
  polygon: LocalPolygon;
  z0: number;
  z1: number;
  wallColor?: RGB;
  roofColor?: RGB;
}

export interface PrismGeometry extends GeometryData {
  /** One index range per input prism (count 0 when the prism was skipped). */
  ranges: IndexRange[];
}

class Writer {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  indices: number[] = [];

  constructor(private readonly withColors: boolean) {}

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  /** Adds a vertex given in the local frame; returns its index. */
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, color?: RGB): number {
    const index = this.vertexCount;
    const o = this.positions.length;
    writeLocalPoint(this.positions, o, x, y, z);
    writeLocalPoint(this.normals, o, nx, ny, nz);
    if (this.withColors) {
      const c = color ?? [1, 1, 1];
      this.colors.push(c[0], c[1], c[2]);
    }
    return index;
  }

  finish(): GeometryData {
    const data: GeometryData = {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      indices: new Uint32Array(this.indices),
    };
    if (this.withColors) data.colors = new Float32Array(this.colors);
    return data;
  }
}

function addCap(writer: Writer, polygon: LocalPolygon, z: number, up: boolean, color?: RGB): void {
  const { vertices, triangles } = triangulate(polygon);
  if (!triangles.length) return;
  const base = writer.vertexCount;
  for (const v of vertices) writer.vertex(v[0], v[1], z, 0, 0, up ? 1 : -1, color);
  for (let t = 0; t < triangles.length; t += 3) {
    if (up) writer.indices.push(base + triangles[t], base + triangles[t + 1], base + triangles[t + 2]);
    else writer.indices.push(base + triangles[t], base + triangles[t + 2], base + triangles[t + 1]);
  }
}

function addWalls(writer: Writer, polygon: LocalPolygon, z0: number, z1: number, color?: RGB): void {
  // Exterior runs counter-clockwise and holes clockwise, so the solid is
  // always on the left of each edge and the outward normal on its right.
  for (const ring of polygon) {
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      const q = ring[(i + 1) % ring.length];
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const length = Math.hypot(dx, dy);
      if (length < 1e-6) continue;
      const nx = dy / length;
      const ny = -dx / length;
      const a = writer.vertex(p[0], p[1], z0, nx, ny, 0, color);
      const b = writer.vertex(q[0], q[1], z0, nx, ny, 0, color);
      const c = writer.vertex(q[0], q[1], z1, nx, ny, 0, color);
      const d = writer.vertex(p[0], p[1], z1, nx, ny, 0, color);
      writer.indices.push(a, b, c, a, c, d);
    }
  }
}

/**
 * Extrudes each polygon from z0 to z1 into one flat-shaded mesh.
 * Bottom faces are omitted unless `bottoms` is set (they sit on the ground
 * or on the floor below).
 */
export function buildPrisms(
  prisms: readonly Prism[],
  options: { bottoms?: boolean } = {},
): PrismGeometry {
  const withColors = prisms.some((p) => p.wallColor || p.roofColor);
  const writer = new Writer(withColors);
  const ranges: IndexRange[] = [];
  for (const prism of prisms) {
    const start = writer.indices.length;
    const polygon = normalisePolygon(prism.polygon);
    const valid =
      polygon.length > 0 &&
      Number.isFinite(prism.z0) &&
      Number.isFinite(prism.z1) &&
      prism.z1 > prism.z0;
    if (valid) {
      addWalls(writer, polygon, prism.z0, prism.z1, prism.wallColor);
      addCap(writer, polygon, prism.z1, true, prism.roofColor ?? prism.wallColor);
      if (options.bottoms) addCap(writer, polygon, prism.z0, false, prism.wallColor);
    }
    ranges.push({ start, count: writer.indices.length - start });
  }
  return { ...writer.finish(), ranges };
}

/** Flat, upward-facing fill of polygons at height z. */
export function buildFlat(polygons: LocalMultiPolygon | null | undefined, z: number): GeometryData {
  const writer = new Writer(false);
  for (const raw of polygons ?? []) {
    const polygon = normalisePolygon(raw);
    if (polygon.length) addCap(writer, polygon, z, true);
  }
  return writer.finish();
}

export interface RibbonLine {
  points: number[][];
  width: number;
}

/** Flat strips of the given width centred on each polyline, at height z. */
export function buildRibbons(lines: readonly RibbonLine[], z: number): GeometryData {
  const writer = new Writer(false);
  for (const line of lines) {
    const pts: number[][] = [];
    for (const p of line.points ?? []) {
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      const last = pts[pts.length - 1];
      if (last && Math.hypot(last[0] - p[0], last[1] - p[1]) < 1e-3) continue;
      pts.push(p);
    }
    const half = line.width / 2;
    if (pts.length < 2 || !(half > 0)) continue;
    const base = writer.vertexCount;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(i - 1, 0)];
      const next = pts[Math.min(i + 1, pts.length - 1)];
      const here = pts[i];
      // Unit directions of the segments meeting at this vertex.
      let d0x = here[0] - prev[0];
      let d0y = here[1] - prev[1];
      let d1x = next[0] - here[0];
      let d1y = next[1] - here[1];
      const l0 = Math.hypot(d0x, d0y);
      const l1 = Math.hypot(d1x, d1y);
      if (l0 < 1e-9) {
        d0x = d1x;
        d0y = d1y;
      } else {
        d0x /= l0;
        d0y /= l0;
      }
      if (l1 < 1e-9) {
        d1x = d0x;
        d1y = d0y;
      } else {
        d1x /= l1;
        d1y /= l1;
      }
      if (l0 < 1e-9) {
        d0x = d1x;
        d0y = d1y;
      }
      // Mitre: average left normal, lengthened to keep the strip width.
      let mx = -(d0y + d1y);
      let my = d0x + d1x;
      const ml = Math.hypot(mx, my);
      if (ml < 1e-6) {
        mx = -d1y;
        my = d1x;
      } else {
        mx /= ml;
        my /= ml;
      }
      const cos = mx * -d1y + my * d1x;
      const scale = half * Math.min(1 / Math.max(cos, 1e-3), 2.5);
      writer.vertex(here[0] + mx * scale, here[1] + my * scale, z, 0, 0, 1);
      writer.vertex(here[0] - mx * scale, here[1] - my * scale, z, 0, 0, 1);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const l0 = base + i * 2;
      const r0 = l0 + 1;
      const l1 = l0 + 2;
      const r1 = l0 + 3;
      writer.indices.push(l0, r0, r1, l0, r1, l1);
    }
  }
  return writer.finish();
}

export interface MeshData {
  positions: Float32Array;
  indices: Uint32Array;
  /** Highest local z in the mesh (0 when empty). */
  maxZ: number;
  /** Local [x, y, z] of the highest vertex, if any. */
  peak: [number, number, number] | null;
}

/** Converts an API mesh (local frame, z up) to three.js axis order, dropping bad triangles. */
export function meshToData(mesh: Mesh | null | undefined): MeshData {
  const src = mesh?.positions ?? [];
  const vertexCount = Math.floor(src.length / 3);
  const positions = localPositionsToThree(src);
  let maxZ = 0;
  let peak: [number, number, number] | null = null;
  for (let i = 0; i < vertexCount; i++) {
    const z = src[i * 3 + 2];
    if (!Number.isFinite(z)) continue;
    if (peak === null || z > maxZ) {
      maxZ = z;
      peak = [src[i * 3], src[i * 3 + 1], z];
    }
  }
  for (let i = 0; i < positions.length; i++) {
    if (!Number.isFinite(positions[i])) positions[i] = 0;
  }
  const raw = mesh?.indices ?? [];
  const indices: number[] = [];
  for (let t = 0; t + 2 < raw.length; t += 3) {
    const a = raw[t];
    const b = raw[t + 1];
    const c = raw[t + 2];
    const ok = [a, b, c].every((i) => Number.isInteger(i) && i >= 0 && i < vertexCount);
    if (ok) indices.push(a, b, c);
  }
  return { positions, indices: new Uint32Array(indices), maxZ, peak };
}

/** Line-segment endpoints (three.js order) tracing every ring at height z. */
export function ringSegments(polygons: LocalMultiPolygon | null | undefined, z: number): number[] {
  const out: number[] = [];
  for (const polygon of polygons ?? []) {
    for (const rawRing of polygon ?? []) {
      const ring = cleanRing(rawRing);
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i];
        const q = ring[(i + 1) % ring.length];
        const o = out.length;
        out.length += 6;
        writeLocalPoint(out, o, p[0], p[1], z);
        writeLocalPoint(out, o + 3, q[0], q[1], z);
      }
    }
  }
  return out;
}

export interface FloorLike {
  z0: number;
  z1: number;
  polygons_local: LocalMultiPolygon;
}

/** Floor lines: the outline of every floor at its top, plus the base of the lowest. */
export function floorLineSegments(floors: readonly FloorLike[]): Float32Array {
  const out: number[] = [];
  let lowest: FloorLike | null = null;
  for (const floor of floors) {
    if (!Number.isFinite(floor.z0) || !Number.isFinite(floor.z1)) continue;
    if (!lowest || floor.z0 < lowest.z0) lowest = floor;
    for (const v of ringSegments(floor.polygons_local, floor.z1)) out.push(v);
  }
  if (lowest) for (const v of ringSegments(lowest.polygons_local, lowest.z0)) out.push(v);
  return new Float32Array(out);
}

/** Keeps only the index ranges that are not hidden. */
export function filterIndices(
  indices: Uint32Array,
  ranges: readonly IndexRange[],
  hidden: ReadonlySet<number>,
): Uint32Array {
  if (!hidden.size) return indices;
  let total = 0;
  ranges.forEach((r, i) => {
    if (!hidden.has(i)) total += r.count;
  });
  const out = new Uint32Array(total);
  let o = 0;
  ranges.forEach((r, i) => {
    if (hidden.has(i)) return;
    out.set(indices.subarray(r.start, r.start + r.count), o);
    o += r.count;
  });
  return out;
}
