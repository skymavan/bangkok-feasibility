import { describe, expect, it } from "vitest";

import {
  buildFlat,
  buildPrisms,
  buildRibbons,
  filterIndices,
  floorLineSegments,
  meshToData,
  ringSegments,
} from "@/three/geometry/builders";
import { localPositionsToThree, localToThree } from "@/three/geometry/coords";
import {
  isMostlyInside,
  normalisePolygon,
  pointInPolygon,
  signedArea,
  triangulate,
} from "@/three/geometry/polygon";

const SQUARE = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];
const HOLE = [
  [4, 4],
  [6, 4],
  [6, 6],
  [4, 6],
];

/** Sum of triangle areas of an indexed mesh whose normal matches `axis` (three.js order). */
function areaFacing(
  data: { positions: Float32Array; normals: Float32Array; indices: Uint32Array },
  axis: 0 | 1 | 2,
  sign: 1 | -1,
): number {
  let total = 0;
  for (let t = 0; t < data.indices.length; t += 3) {
    const [a, b, c] = [data.indices[t], data.indices[t + 1], data.indices[t + 2]];
    if (Math.sign(data.normals[a * 3 + axis]) !== sign) continue;
    const p = (i: number) => [data.positions[i * 3], data.positions[i * 3 + 1], data.positions[i * 3 + 2]];
    const [pa, pb, pc] = [p(a), p(b), p(c)];
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    total += Math.hypot(cross[0], cross[1], cross[2]) / 2;
  }
  return total;
}

/** True when every triangle's winding agrees with its stored normal. */
function windingMatchesNormals(data: {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}): boolean {
  for (let t = 0; t < data.indices.length; t += 3) {
    const [a, b, c] = [data.indices[t], data.indices[t + 1], data.indices[t + 2]];
    const p = (i: number) => [data.positions[i * 3], data.positions[i * 3 + 1], data.positions[i * 3 + 2]];
    const [pa, pb, pc] = [p(a), p(b), p(c)];
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const dot =
      cross[0] * data.normals[a * 3] + cross[1] * data.normals[a * 3 + 1] + cross[2] * data.normals[a * 3 + 2];
    if (dot <= 0) return false;
  }
  return true;
}

describe("local → three.js axes", () => {
  it("maps east to x, up to y and north to -z", () => {
    expect(localToThree(1, 0, 0)).toEqual([1, 0, -0]);
    expect(localToThree(0, 1, 0)).toEqual([0, 0, -1]);
    expect(localToThree(0, 0, 1)).toEqual([0, 1, -0]);
    expect(localToThree(3, 4, 5)).toEqual([3, 5, -4]);
  });

  it("converts flat position arrays", () => {
    expect(Array.from(localPositionsToThree([1, 2, 3, 4, 5, 6]))).toEqual([1, 3, -2, 4, 6, -5]);
  });
});

describe("polygons", () => {
  it("normalises winding: exterior counter-clockwise, holes clockwise", () => {
    const clockwise = [...SQUARE].reverse();
    const ccwHole = HOLE;
    const [exterior, hole] = normalisePolygon([clockwise, ccwHole]);
    expect(signedArea(exterior)).toBeGreaterThan(0);
    expect(signedArea(hole)).toBeLessThan(0);
  });

  it("drops degenerate rings and tolerates a repeated closing vertex", () => {
    expect(normalisePolygon([[[0, 0], [1, 1]]])).toEqual([]);
    expect(normalisePolygon([[[0, 0], [5, 0], [10, 0]]])).toEqual([]);
    expect(normalisePolygon([[...SQUARE, SQUARE[0]]])[0]).toHaveLength(4);
    expect(normalisePolygon(null)).toEqual([]);
  });

  it("triangulates with holes respected", () => {
    const polygon = normalisePolygon([SQUARE, HOLE]);
    const { vertices, triangles } = triangulate(polygon);
    let area = 0;
    for (let t = 0; t < triangles.length; t += 3) {
      const [a, b, c] = [vertices[triangles[t]], vertices[triangles[t + 1]], vertices[triangles[t + 2]]];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      expect(cross).toBeGreaterThan(0); // counter-clockwise
      area += cross / 2;
    }
    expect(area).toBeCloseTo(100 - 4, 6);
  });

  it("tests points against polygons with holes", () => {
    const polygon = [SQUARE, HOLE];
    expect(pointInPolygon(1, 1, polygon)).toBe(true);
    expect(pointInPolygon(5, 5, polygon)).toBe(false);
    expect(pointInPolygon(11, 5, polygon)).toBe(false);
  });

  it("spots buildings standing on the plot", () => {
    const plot = [SQUARE];
    const inside = [[2, 2], [4, 2], [4, 4], [2, 4]];
    const straddling = [[8, 8], [14, 8], [14, 14], [8, 14]];
    const outside = [[20, 20], [24, 20], [24, 24], [20, 24]];
    expect(isMostlyInside(inside, plot)).toBe(true);
    expect(isMostlyInside(straddling, plot)).toBe(false);
    expect(isMostlyInside(outside, plot)).toBe(false);
    expect(isMostlyInside(inside, [])).toBe(false);
  });
});

describe("extrusion", () => {
  it("builds walls and a roof with outward-facing triangles", () => {
    const data = buildPrisms([{ polygon: [SQUARE], z0: 0, z1: 3 }]);
    // 4 walls × 4 vertices + 4 roof vertices
    expect(data.positions.length / 3).toBe(20);
    expect(data.indices.length / 3).toBe(4 * 2 + 2);
    expect(windingMatchesNormals(data)).toBe(true);
    // Roof faces up (three.js +y) and covers the footprint.
    expect(areaFacing(data, 1, 1)).toBeCloseTo(100, 4);
    // Heights land on three.js y.
    const ys = Array.from(data.positions).filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBe(3);
    // North (local +y) is three.js -z.
    const zs = Array.from(data.positions).filter((_, i) => i % 3 === 2);
    expect(Math.min(...zs)).toBe(-10);
    expect(Math.max(...zs)).toBeCloseTo(0, 9);
  });

  it("gives the same solid whichever way the ring is wound", () => {
    const data = buildPrisms([{ polygon: [[...SQUARE].reverse()], z0: 0, z1: 3 }]);
    expect(windingMatchesNormals(data)).toBe(true);
    expect(areaFacing(data, 0, 1)).toBeCloseTo(30, 4); // east wall
    expect(areaFacing(data, 0, -1)).toBeCloseTo(30, 4); // west wall
  });

  it("respects holes", () => {
    const data = buildPrisms([{ polygon: [SQUARE, HOLE], z0: 0, z1: 2 }]);
    expect(windingMatchesNormals(data)).toBe(true);
    expect(areaFacing(data, 1, 1)).toBeCloseTo(96, 4);
    // 4 outer + 4 inner walls
    expect(data.indices.length / 3).toBeGreaterThanOrEqual(16 + 8);
  });

  it("records one index range per prism and skips invalid ones", () => {
    const data = buildPrisms([
      { polygon: [SQUARE], z0: 0, z1: 3 },
      { polygon: [], z0: 0, z1: 3 },
      { polygon: [SQUARE], z0: 3, z1: 3 },
      { polygon: [HOLE], z0: 0, z1: 6 },
    ]);
    expect(data.ranges).toHaveLength(4);
    expect(data.ranges[1].count).toBe(0);
    expect(data.ranges[2].count).toBe(0);
    expect(data.ranges[0].count).toBe(30);
    expect(data.ranges[3].start).toBe(30);
    const kept = filterIndices(data.indices, data.ranges, new Set([0]));
    expect(kept.length).toBe(data.ranges[3].count);
    expect(filterIndices(data.indices, data.ranges, new Set())).toBe(data.indices);
  });

  it("writes per-vertex colours when asked", () => {
    const data = buildPrisms([
      { polygon: [SQUARE], z0: 0, z1: 3, wallColor: [1, 0, 0], roofColor: [0, 1, 0] },
    ]);
    expect(data.colors?.length).toBe(data.positions.length);
    expect(Array.from(data.colors ?? []).slice(0, 3)).toEqual([1, 0, 0]);
  });
});

describe("flat fills and ribbons", () => {
  it("fills polygons at a height", () => {
    const data = buildFlat([[SQUARE], [HOLE]], 0.1);
    expect(areaFacing(data, 1, 1)).toBeCloseTo(104, 4);
    expect(new Set(Array.from(data.positions).filter((_, i) => i % 3 === 1))).toEqual(
      new Set([Math.fround(0.1)]),
    );
    expect(buildFlat(null, 0).indices.length).toBe(0);
  });

  it("builds a road ribbon of the right width", () => {
    const data = buildRibbons([{ points: [[0, 0], [100, 0]], width: 6 }], 0);
    expect(windingMatchesNormals(data)).toBe(true);
    expect(areaFacing(data, 1, 1)).toBeCloseTo(600, 3);
  });

  it("mitres a bend without collapsing and skips bad lines", () => {
    const data = buildRibbons(
      [
        { points: [[0, 0], [50, 0], [50, 50]], width: 8 },
        { points: [[0, 0]], width: 8 },
        { points: [[0, 0], [10, 0]], width: 0 },
      ],
      0,
    );
    expect(data.positions.length / 3).toBe(6);
    expect(windingMatchesNormals(data)).toBe(true);
    expect(areaFacing(data, 1, 1)).toBeCloseTo(800, 0);
  });
});

describe("API meshes and floor lines", () => {
  it("converts axes, finds the peak and drops bad triangles", () => {
    const data = meshToData({
      positions: [0, 0, 0, 10, 0, 0, 10, 10, 12, 0, 10, 5],
      indices: [0, 1, 2, 0, 2, 3, 0, 1, 9],
    });
    expect(Array.from(data.positions.slice(6, 9))).toEqual([10, 12, -10]);
    expect(Array.from(data.indices)).toEqual([0, 1, 2, 0, 2, 3]);
    expect(data.maxZ).toBe(12);
    expect(data.peak).toEqual([10, 10, 12]);
  });

  it("is safe on an empty mesh", () => {
    const data = meshToData({ positions: [], indices: [] });
    expect(data.indices.length).toBe(0);
    expect(data.peak).toBeNull();
    expect(meshToData(null).positions.length).toBe(0);
  });

  it("traces rings as line segments", () => {
    const segments = ringSegments([[SQUARE]], 3);
    expect(segments.length).toBe(4 * 6);
    expect(segments.slice(0, 6)).toEqual([0, 3, -0, 10, 3, -0]);
  });

  it("draws a line at the top of each floor and the base of the lowest", () => {
    const floors = [
      { z0: 0, z1: 3, polygons_local: [[SQUARE]] },
      { z0: 3, z1: 6, polygons_local: [[SQUARE]] },
    ];
    const lines = floorLineSegments(floors);
    expect(lines.length).toBe(3 * 4 * 6);
    const heights = new Set(Array.from(lines).filter((_, i) => i % 3 === 1));
    expect(heights).toEqual(new Set([0, 3, 6]));
  });
});
