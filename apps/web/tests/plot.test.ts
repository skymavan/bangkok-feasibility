import { describe, expect, it } from "vitest";

import {
  type Ring,
  closeRing,
  edgeLengthM,
  isSelfIntersecting,
  openRing,
  remapEdgeIndices,
  ringCentroid,
  ringEdges,
  toPolygonGeometry,
  validateRing,
} from "@/lib/plot";

const A: [number, number] = [100.606, 13.7888];
const B: [number, number] = [100.6064, 13.7888];
const C: [number, number] = [100.6064, 13.7893];
const D: [number, number] = [100.606, 13.7893];
const SQUARE: Ring = [A, B, C, D];

describe("rings", () => {
  it("drops the closing vertex and repeated points", () => {
    expect(openRing([A, B, B, C, D, A])).toEqual(SQUARE);
    expect(openRing([A, B, C, D])).toEqual(SQUARE);
  });

  it("closes a ring for GeoJSON", () => {
    expect(closeRing(SQUARE)).toEqual([A, B, C, D, A]);
    expect(toPolygonGeometry(SQUARE)).toEqual({
      type: "Polygon",
      coordinates: [[A, B, C, D, A]],
    });
  });

  it("numbers edges from vertex i to vertex i+1 and wraps at the end", () => {
    const edges = ringEdges(SQUARE);
    expect(edges).toHaveLength(4);
    expect(edges[0]).toEqual({ index: 0, a: A, b: B });
    expect(edges[3]).toEqual({ index: 3, a: D, b: A });
  });

  it("measures edges in metres", () => {
    const [south, east] = ringEdges(SQUARE).map(edgeLengthM);
    expect(south).toBeGreaterThan(43);
    expect(south).toBeLessThan(43.5);
    expect(east).toBeGreaterThan(55);
    expect(east).toBeLessThan(55.6);
  });

  it("finds the centroid", () => {
    const c = ringCentroid(SQUARE);
    expect(c?.[0]).toBeCloseTo(100.6062, 6);
    expect(c?.[1]).toBeCloseTo(13.78905, 6);
    expect(ringCentroid([])).toBeNull();
  });
});

describe("validation", () => {
  it("accepts a simple polygon", () => {
    expect(validateRing(SQUARE)).toBeNull();
  });

  it("rejects a bow-tie", () => {
    const bowTie: Ring = [A, C, B, D];
    expect(isSelfIntersecting(bowTie)).toBe(true);
    expect(validateRing(bowTie)).toBe("self_intersecting");
  });

  it("rejects too few points and zero area", () => {
    expect(validateRing([A, B])).toBe("too_few_points");
    expect(validateRing([A, [100.6062, 13.7888], B])).toBe("degenerate");
  });
});

describe("edge marks follow the plot through edits", () => {
  it("keeps indices when no vertex was added or removed", () => {
    const moved: Ring = [A, B, [100.6065, 13.7894], D];
    expect(remapEdgeIndices(SQUARE, moved, [0, 2])).toEqual([0, 2]);
  });

  it("passes a mark to both halves when a corner is inserted on a marked edge", () => {
    const M: [number, number] = [100.6062, 13.7888];
    const split: Ring = [A, M, B, C, D];
    expect(remapEdgeIndices(SQUARE, split, [0])).toEqual([0, 1]);
  });

  it("shifts later indices when a corner is inserted before them", () => {
    const M: [number, number] = [100.6062, 13.7888];
    const split: Ring = [A, M, B, C, D];
    // Old edge 2 (C→D) is new edge 3.
    expect(remapEdgeIndices(SQUARE, split, [2])).toEqual([3]);
  });

  it("drops the mark when a removed corner merges a marked and an unmarked edge", () => {
    const triangle: Ring = [A, C, D]; // B removed: A→B (marked) and B→C (unmarked) merge
    expect(remapEdgeIndices(SQUARE, triangle, [0])).toEqual([]);
  });

  it("keeps the mark when both merged edges were marked", () => {
    const triangle: Ring = [A, C, D];
    expect(remapEdgeIndices(SQUARE, triangle, [0, 1])).toEqual([0]);
  });

  it("handles the wrap-around edge", () => {
    const M: [number, number] = [100.606, 13.789];
    const split: Ring = [A, B, C, D, M]; // corner inserted on D→A
    expect(remapEdgeIndices(SQUARE, split, [3])).toEqual([3, 4]);
  });

  it("returns nothing for an unrelated outline", () => {
    const other: Ring = [
      [100.7, 13.7],
      [100.701, 13.7],
      [100.701, 13.701],
    ];
    expect(remapEdgeIndices(SQUARE, other, [0, 1])).toEqual([]);
  });
});
