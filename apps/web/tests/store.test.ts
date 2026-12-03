import { beforeEach, describe, expect, it } from "vitest";

import type { AnalyzeResponse } from "@/lib/api/types";
import type { Ring } from "@/lib/plot";
import { DEFAULT_OPTIONS } from "@/lib/request";
import { selectRoadMarked, useAppStore } from "@/lib/store";

const RING: Ring = [
  [100.606, 13.7888],
  [100.6064, 13.7888],
  [100.6064, 13.7893],
  [100.606, 13.7893],
];

// Only the fields the selection logic reads.
function analysis(concepts: { id: string; envelope_id: string }[]): AnalyzeResponse {
  return {
    envelopes: ["low", "mid", "high"].map((id) => ({ id, available: true })),
    concepts: concepts.map((c) => ({ ...c, passes: true })),
  } as unknown as AnalyzeResponse;
}

describe("selection after a new analysis", () => {
  beforeEach(() => {
    useAppStore.setState({ plot: RING, analysis: null, selectedEnvelope: null, selectedConcept: null });
  });

  it("moves the envelope to the concept's height class when no concept fits the old one", () => {
    // Detached house: low-rise envelope and a house concept selected.
    useAppStore.setState({ selectedEnvelope: "low", selectedConcept: "house_full" });

    // Back to condominium: the house concept is gone and nothing is low-rise.
    useAppStore.getState().setAnalysis(
      analysis([
        { id: "max_yield", envelope_id: "mid" },
        { id: "tower", envelope_id: "high" },
      ]),
    );

    const { selectedConcept, selectedEnvelope } = useAppStore.getState();
    expect(selectedConcept).toBe("max_yield");
    expect(selectedEnvelope).toBe("mid");
  });

  it("keeps an envelope the user picked while their concept is still there", () => {
    // The user is inspecting the high-rise envelope with a mid-rise concept selected.
    useAppStore.setState({ selectedEnvelope: "high", selectedConcept: "max_yield" });

    useAppStore.getState().setAnalysis(analysis([{ id: "max_yield", envelope_id: "mid" }]));

    const { selectedConcept, selectedEnvelope } = useAppStore.getState();
    expect(selectedConcept).toBe("max_yield");
    expect(selectedEnvelope).toBe("high");
  });
});

describe("selectRoadMarked", () => {
  beforeEach(() => {
    useAppStore.getState().replacePlot(RING, null);
  });

  it("is false with no road, and with a road that has no side", () => {
    expect(selectRoadMarked(useAppStore.getState())).toBe(false);
    useAppStore.getState().addFrontage();
    expect(selectRoadMarked(useAppStore.getState())).toBe(false);
  });

  it("is true once a side is marked, and false again when it is unmarked", () => {
    useAppStore.getState().toggleEdge(0);
    expect(selectRoadMarked(useAppStore.getState())).toBe(true);
    useAppStore.getState().toggleEdge(0);
    expect(selectRoadMarked(useAppStore.getState())).toBe(false);
  });
});

const SOI = { edge_indices: [0], road_width_m: 10, road_name: "Soi", width_source: "bma_register" as const };
const OTHER_RING: Ring = RING.map(([lon, lat]) => [lon + 0.001, lat]);
const get = () => useAppStore.getState();

describe("restore point", () => {
  beforeEach(() => {
    useAppStore.setState({ restorePoint: null });
    get().replacePlot(RING, SOI);
  });

  it("Redraw then Cancel brings the plot and its road back", () => {
    const revision = get().plotRevision;
    get().startDrawing();
    expect(get().plot).toBeNull();
    expect(get().drawMode).toBe("drawing");

    get().cancelDrawing();

    expect(get().plot).toEqual(RING);
    expect(get().frontages[0]).toMatchObject({ edgeIndices: [0], widthM: 10, roadName: "Soi" });
    expect(get().drawMode).toBe("editing");
    // the map editor reloads the outline on a new revision
    expect(get().plotRevision).toBeGreaterThan(revision + 1);
    expect(get().restorePoint).toBeNull();
  });

  it("Clear then Restore brings the plot back", () => {
    get().clearPlot();
    expect(get().plot).toBeNull();
    expect(get().restorePoint).not.toBeNull();

    get().restorePlot();

    expect(get().plot).toEqual(RING);
    expect(get().frontages[0].edgeIndices).toEqual([0]);
    expect(get().drawMode).toBe("editing");
    expect(get().restorePoint).toBeNull();
  });

  it("cancelling a fresh drawing after Clear stays empty and keeps the offer to restore", () => {
    get().clearPlot();
    get().startDrawing();
    get().cancelDrawing();
    expect(get().plot).toBeNull();
    expect(get().drawMode).toBe("idle");
    expect(get().restorePoint).not.toBeNull();
  });

  it("a new plot discards the restore point", () => {
    get().clearPlot();
    get().replacePlot(OTHER_RING, null);
    expect(get().restorePoint).toBeNull();

    get().clearPlot();
    get().startDrawing();
    get().setPlotFromMap(OTHER_RING, { live: false, created: true });
    expect(get().restorePoint).toBeNull();
  });

  it("restoring with nothing saved does nothing", () => {
    get().clearPlot();
    useAppStore.setState({ restorePoint: null });
    get().restorePlot();
    expect(get().plot).toBeNull();
  });
});

describe("hydrate", () => {
  it("loads a shared study as an editable plot", () => {
    get().clearPlot();
    get().hydrate({
      plot: RING,
      frontages: [{ edgeIndices: [1], widthM: 12, roadName: "Soi" }],
      buildingType: "detached_house",
      options: { ...DEFAULT_OPTIONS, count_parking_in_far: false },
    });
    const state = get();
    expect(state.plot).toEqual(RING);
    expect(state.drawMode).toBe("editing");
    expect(state.buildingType).toBe("detached_house");
    expect(state.options.count_parking_in_far).toBe(false);
    // a width from a link is never presented as the register's
    expect(state.frontages[0]).toMatchObject({
      edgeIndices: [1],
      widthM: 12,
      widthSource: "user",
      roadName: "Soi",
      roadId: null,
    });
    // the road that came with the link is kept; none is auto-detected over it
    expect(state.autoFrontage).toBe(false);
    expect(state.restorePoint).toBeNull();
  });

  it("confirms a shared width against the register once the roads are known", () => {
    get().hydrate({
      plot: RING,
      frontages: [{ edgeIndices: [0], widthM: 10, roadName: "Soi" }],
      buildingType: "condominium",
      options: { ...DEFAULT_OPTIONS },
    });
    const road = { road_id: 7, name_th: "Soi", row_width_m: 10, distance_m: 2, suggested_edge_indices: [0] };
    get().setCandidates([road as never], null);
    expect(get().frontages[0]).toMatchObject({ roadId: 7, widthSource: "bma_register" });
  });

  it("leaves a shared width that differs from the register marked as unconfirmed", () => {
    get().hydrate({
      plot: RING,
      frontages: [{ edgeIndices: [0], widthM: 30, roadName: "Soi" }],
      buildingType: "condominium",
      options: { ...DEFAULT_OPTIONS },
    });
    const road = { road_id: 7, name_th: "Soi", row_width_m: 10, distance_m: 2, suggested_edge_indices: [0] };
    get().setCandidates([road as never], null);
    expect(get().frontages[0]).toMatchObject({ roadId: 7, widthM: 30, widthSource: "user" });
  });
});

const road = (id: number, name: string, width: number) =>
  ({ road_id: id, name_th: name, row_width_m: width, distance_m: 2, suggested_edge_indices: [0] }) as never;

describe("review fixes", () => {
  beforeEach(() => {
    useAppStore.setState({ restorePoint: null });
    get().replacePlot(RING, null);
    get().setCandidates([road(7, "Soi", 10)], null);
    get().applyCandidate(0, road(7, "Soi", 10));
  });

  it("starts from a road taken from the register", () => {
    expect(get().frontages[0]).toMatchObject({ roadId: 7, widthM: 10, widthSource: "bma_register" });
  });

  it("choosing 'another road' no longer claims the register's width", () => {
    get().setFrontageName(0, "");
    expect(get().frontages[0]).toMatchObject({ roadId: null, widthM: 10, widthSource: "user" });
  });

  it("a road that is no longer near the plot stops being presented as the register's", () => {
    get().setCandidates([road(9, "Elsewhere", 6)], null);
    expect(get().frontages[0]).toMatchObject({ roadId: null, widthM: 10, widthSource: "user" });
  });

  it("a failed road lookup leaves the road as it was", () => {
    get().setCandidates([], null, false);
    expect(get().frontages[0]).toMatchObject({ roadId: 7, widthSource: "bma_register" });
  });

  it("re-links a named road to the register entry with the same width", () => {
    get().hydrate({
      plot: RING,
      frontages: [{ edgeIndices: [0], widthM: 9, roadName: "Soi" }],
      buildingType: "condominium",
      options: { ...DEFAULT_OPTIONS },
    });
    // the register lists this name at several widths; the 10 m entry comes first
    get().setCandidates([road(1, "Soi", 10), road(2, "Soi", 9)], null);
    expect(get().frontages[0]).toMatchObject({ roadId: 2, widthM: 9, widthSource: "bma_register" });
  });

  it("restoring a cleared plot does not bring back figures computed for other inputs", () => {
    useAppStore.setState({
      analysis: { ok: true } as never,
      analysisStatus: "ready",
      selectedConcept: "max-yield",
    });
    get().clearPlot();
    get().setBuildingType("detached_house");
    get().restorePlot();
    expect(get().plot).toEqual(RING);
    expect(get().analysis).toBeNull();
    expect(get().analysisStatus).toBe("idle");
    expect(get().selectedConcept).toBeNull();
  });
});
