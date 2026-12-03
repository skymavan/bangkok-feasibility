import { describe, expect, it } from "vitest";

import type { Ring } from "@/lib/plot";
import {
  DEFAULT_OPTIONS,
  type FrontageDraft,
  buildAnalyzeRequest,
  sidesOffRoad,
  snapRoadWidth,
  toApiFrontages,
} from "@/lib/request";

const RING: Ring = [
  [100.606, 13.7888],
  [100.6064, 13.7888],
  [100.6064, 13.7893],
  [100.606, 13.7893],
];

function draft(partial: Partial<FrontageDraft>): FrontageDraft {
  return {
    id: "f",
    edgeIndices: [0],
    widthM: 8,
    widthSource: "user",
    roadName: null,
    roadId: null,
    ...partial,
  };
}

describe("frontages sent to the API", () => {
  it("drops roads with no marked edge", () => {
    expect(toApiFrontages([draft({ edgeIndices: [] })], 4)).toEqual([]);
  });

  it("drops out-of-range, non-integer and duplicate edges", () => {
    const [f] = toApiFrontages([draft({ edgeIndices: [2, 0, 2, 7, -1, 1.5] })], 4);
    expect(f.edge_indices).toEqual([0, 2]);
  });

  it("gives an edge to the first road that claims it", () => {
    const out = toApiFrontages(
      [draft({ id: "a", edgeIndices: [0, 1] }), draft({ id: "b", edgeIndices: [1, 2] })],
      4,
    );
    expect(out.map((f) => f.edge_indices)).toEqual([[0, 1], [2]]);
  });

  it("never sends more than two roads", () => {
    const out = toApiFrontages(
      [draft({ edgeIndices: [0] }), draft({ edgeIndices: [1] }), draft({ edgeIndices: [2] })],
      4,
    );
    expect(out).toHaveLength(2);
  });

  it("carries the width, its source and the road name", () => {
    const [f] = toApiFrontages(
      [draft({ widthM: 6, widthSource: "bma_register", roadName: "ซอยลาดพร้าว 69" })],
      4,
    );
    expect(f).toEqual({
      edge_indices: [0],
      road_width_m: 6,
      road_name: "ซอยลาดพร้าว 69",
      width_source: "bma_register",
      is_public: true,
    });
  });
});

describe("analyze request", () => {
  it("closes the ring and passes the scene origin", () => {
    const request = buildAnalyzeRequest({
      plot: RING,
      frontages: [draft({})],
      buildingType: "condominium",
      options: DEFAULT_OPTIONS,
      origin: { lon: 100.6062, lat: 13.789 },
    });
    expect(request.plot.type).toBe("Polygon");
    expect(request.plot.coordinates[0]).toHaveLength(5);
    expect(request.plot.coordinates[0][4]).toEqual(RING[0]);
    expect(request.origin).toEqual({ lon: 100.6062, lat: 13.789 });
    expect(request.building_type).toBe("condominium");
    expect(request.frontages).toHaveLength(1);
  });

  it("still builds a request with no road, so the backend can explain what is missing", () => {
    const request = buildAnalyzeRequest({
      plot: RING,
      frontages: [],
      buildingType: "detached_house",
      options: DEFAULT_OPTIONS,
      origin: null,
    });
    expect(request.frontages).toEqual([]);
    expect(request.origin).toBeNull();
  });

  it("keeps options inside the limits the API accepts", () => {
    const request = buildAnalyzeRequest({
      plot: RING,
      frontages: [],
      buildingType: "condominium",
      options: { ...DEFAULT_OPTIONS, floor_to_floor_m: 99, avg_unit_area_m2: 1 },
      origin: null,
    });
    expect(request.options?.floor_to_floor_m).toBe(6);
    expect(request.options?.avg_unit_area_m2).toBe(20);
  });
});

describe("road width input", () => {
  it("snaps to half metres within 3–60 m", () => {
    expect(snapRoadWidth(7.26)).toBe(7.5);
    expect(snapRoadWidth(1)).toBe(3);
    expect(snapRoadWidth(500)).toBe(60);
    expect(snapRoadWidth(Number.NaN)).toBe(3);
  });
});

describe("sidesOffRoad", () => {
  it("lists the marked sides the register does not place along the road", () => {
    expect(sidesOffRoad([0, 2], { suggested_edge_indices: [0] })).toEqual([2]);
  });

  it("is empty when every marked side runs along the road", () => {
    expect(sidesOffRoad([0, 1], { suggested_edge_indices: [1, 0] })).toEqual([]);
  });

  it("flags every marked side of a road that does not touch the plot", () => {
    expect(sidesOffRoad([1, 3], { suggested_edge_indices: [] })).toEqual([1, 3]);
  });

  it("has nothing to say for a road that is not in the register", () => {
    expect(sidesOffRoad([0], null)).toEqual([]);
  });
});
