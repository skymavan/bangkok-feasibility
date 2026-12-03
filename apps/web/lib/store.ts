import { create } from "zustand";

import type {
  AnalysisOptions,
  AnalyzeResponse,
  BuildingType,
  ContextResponse,
  EnvelopeId,
  LonLat,
  MetaResponse,
  RoadCandidate,
  ZoneLookupResponse,
} from "@/lib/api/types";
import {
  type PlotIssue,
  type Ring,
  remapEdgeIndices,
  validateRing,
} from "@/lib/plot";
import {
  DEFAULT_OPTIONS,
  DEFAULT_ROAD_WIDTH,
  type FrontageDraft,
  MAX_FRONTAGES,
  snapRoadWidth,
} from "@/lib/request";
import type { SharedStudy } from "@/lib/share";

export type ViewMode = "map" | "split" | "3d";
export type Basemap = "satellite" | "streets";
export type DrawMode = "idle" | "drawing" | "editing";
export type ApiStatus = "unknown" | "ok" | "down";
export type LoadStatus = "idle" | "loading" | "ready" | "error";

export interface SceneLayers {
  surroundings: boolean;
  roads: boolean;
  setbacks: boolean;
  envelope: boolean;
  concept: boolean;
  heightPlane: boolean;
  labels: boolean;
}

export const DEMO_CENTER: LonLat = { lon: 100.6062, lat: 13.789 };

let frontageSeq = 0;
function newFrontage(partial: Partial<FrontageDraft> = {}): FrontageDraft {
  frontageSeq += 1;
  return {
    id: `f${frontageSeq}`,
    edgeIndices: [],
    widthM: DEFAULT_ROAD_WIDTH,
    widthSource: "user",
    roadName: null,
    roadId: null,
    ...partial,
  };
}

function candidateFields(candidate: RoadCandidate): Partial<FrontageDraft> {
  const hasWidth = typeof candidate.row_width_m === "number" && candidate.row_width_m > 0;
  return {
    roadId: candidate.road_id,
    roadName: candidate.name_th ?? null,
    ...(hasWidth
      ? { widthM: candidate.row_width_m as number, widthSource: "bma_register" as const }
      : {}),
  };
}

function pickSelection(
  analysis: AnalyzeResponse,
  prevEnvelope: EnvelopeId | null,
  prevConcept: string | null,
): { envelope: EnvelopeId | null; concept: string | null } {
  const concepts = analysis.concepts ?? [];
  const envelopes = analysis.envelopes ?? [];
  const usable = (id: EnvelopeId | null | undefined) =>
    id ? envelopes.find((e) => e.id === id && e.available) : undefined;
  // Keep the user's choice while it stays valid; otherwise mid-rise if
  // available, else the first available height class.
  const envelope =
    usable(prevEnvelope) ??
    usable("mid") ??
    envelopes.find((e) => e.available) ??
    envelopes.find((e) => e.id === prevEnvelope) ??
    envelopes[0] ??
    null;
  const fitting =
    concepts.find((c) => c.id === prevConcept) ??
    concepts.find((c) => c.envelope_id === envelope?.id && c.passes) ??
    concepts.find((c) => c.envelope_id === envelope?.id);
  if (fitting) return { envelope: envelope?.id ?? null, concept: fitting.id };
  // No concept for this height class: take one from another class and show its
  // envelope with it, so the building is never drawn outside the envelope.
  const other = concepts.find((c) => c.passes) ?? concepts[0];
  const otherEnvelope = envelopes.find((e) => e.id === other?.envelope_id) ?? envelope;
  return { envelope: otherEnvelope?.id ?? null, concept: other?.id ?? null };
}

export interface PresetFrontage {
  edge_indices: number[];
  road_width_m: number;
  road_name: string | null;
  width_source: "bma_register" | "user";
}

export interface AppState {
  // service
  api: ApiStatus;
  apiMessage: string | null;
  retryNonce: number;
  meta: MetaResponse | null;

  // plot
  plot: Ring | null;
  plotIssue: PlotIssue | null;
  /** Bumped when the plot is replaced from outside the map (sample, clear). */
  plotRevision: number;
  /** True while a corner or a slider is being dragged. */
  liveEdit: boolean;
  drawMode: DrawMode;
  drawNotice: string | null;
  /** The plot as it was before Redraw or Clear, so either can be undone. */
  restorePoint: RestorePoint | null;

  // roads
  frontages: FrontageDraft[];
  activeFrontage: number;
  autoFrontage: boolean;
  candidates: RoadCandidate[];
  candidatesNote: string | null;
  candidatesStatus: LoadStatus;
  hoveredEdge: number | null;

  // inputs
  buildingType: BuildingType;
  options: AnalysisOptions;

  // scene
  origin: LonLat;
  mapCentre: LonLat;
  context: ContextResponse | null;
  contextStatus: LoadStatus;
  contextMessage: string | null;

  // results
  analysis: AnalyzeResponse | null;
  analysisStatus: LoadStatus;
  analysisMessage: string | null;
  zoneLookup: ZoneLookupResponse | null;
  selectedEnvelope: EnvelopeId | null;
  selectedConcept: string | null;

  // view
  view: ViewMode;
  basemap: Basemap;
  showZoning: boolean;
  layers: SceneLayers;
  frameNonce: number;

  // actions
  setApi: (status: ApiStatus, message?: string | null) => void;
  retry: () => void;
  setMeta: (meta: MetaResponse) => void;

  startDrawing: () => void;
  cancelDrawing: () => void;
  setDrawNotice: (notice: string | null) => void;
  /** A plot arriving from the map (drawn or edited). */
  setPlotFromMap: (ring: Ring, info: { live: boolean; created: boolean }) => void;
  /** A plot set from outside the map (sample plots), with its road if known. */
  replacePlot: (ring: Ring, frontage?: PresetFrontage | null) => void;
  clearPlot: () => void;
  /** Brings back the plot that Clear removed. */
  restorePlot: () => void;
  /** Loads a study from a share link. */
  hydrate: (shared: SharedStudy) => void;
  setLiveEdit: (live: boolean) => void;

  toggleEdge: (edgeIndex: number) => void;
  setHoveredEdge: (edgeIndex: number | null) => void;
  setActiveFrontage: (index: number) => void;
  addFrontage: () => void;
  removeFrontage: (index: number) => void;
  setFrontageWidth: (index: number, widthM: number) => void;
  setFrontageName: (index: number, name: string) => void;
  applyCandidate: (index: number, candidate: RoadCandidate) => void;
  /** `ok` is false when the lookup failed, so nothing is concluded from an empty list. */
  setCandidates: (candidates: RoadCandidate[], note: string | null, ok?: boolean) => void;
  setCandidatesStatus: (status: LoadStatus) => void;

  setBuildingType: (type: BuildingType) => void;
  setOptions: (patch: Partial<AnalysisOptions>) => void;
  resetOptions: () => void;

  setOrigin: (origin: LonLat) => void;
  setMapCentre: (centre: LonLat) => void;
  setContext: (context: ContextResponse) => void;
  setContextStatus: (status: LoadStatus, message?: string | null) => void;

  setAnalysis: (analysis: AnalyzeResponse) => void;
  setAnalysisStatus: (status: LoadStatus, message?: string | null) => void;
  setZoneLookup: (lookup: ZoneLookupResponse | null) => void;
  selectEnvelope: (id: EnvelopeId) => void;
  selectConcept: (id: string) => void;

  setView: (view: ViewMode) => void;
  setBasemap: (basemap: Basemap) => void;
  setShowZoning: (show: boolean) => void;
  toggleLayer: (layer: keyof SceneLayers) => void;
  requestFrame: () => void;
}

const EMPTY_PLOT_STATE = {
  plot: null,
  plotIssue: null,
  liveEdit: false,
  frontages: [] as FrontageDraft[],
  activeFrontage: 0,
  candidates: [] as RoadCandidate[],
  candidatesNote: null,
  candidatesStatus: "idle" as LoadStatus,
  hoveredEdge: null,
  analysis: null,
  analysisStatus: "idle" as LoadStatus,
  analysisMessage: null,
  zoneLookup: null,
  selectedEnvelope: null,
  selectedConcept: null,
};

type PlotSnapshot = { [K in keyof typeof EMPTY_PLOT_STATE]: AppState[K] };

export interface RestorePoint {
  /** Redraw is undone by Cancel; Clear by "Restore the cleared plot". */
  from: "redraw" | "clear";
  snapshot: PlotSnapshot;
}

function snapshotOf(state: AppState): PlotSnapshot {
  const snapshot = {} as Record<string, unknown>;
  for (const key of Object.keys(EMPTY_PLOT_STATE) as (keyof PlotSnapshot)[]) {
    snapshot[key] = state[key];
  }
  return { ...(snapshot as PlotSnapshot), liveEdit: false, hoveredEdge: null };
}

function restored(state: AppState, point: RestorePoint): Partial<AppState> {
  return {
    ...point.snapshot,
    // The building type or assumptions may have changed since; the figures are
    // recomputed rather than shown as current.
    analysis: null,
    analysisStatus: "idle",
    analysisMessage: null,
    selectedEnvelope: null,
    selectedConcept: null,
    restorePoint: null,
    plotRevision: state.plotRevision + 1,
    drawMode: "editing",
    drawNotice: null,
    autoFrontage: false,
    frameNonce: state.frameNonce + 1,
  };
}

/** True once at least one side of the plot is marked as facing a road. */
export const selectRoadMarked = (s: Pick<AppState, "frontages">): boolean =>
  s.frontages.some((f) => f.edgeIndices.length > 0);

export const useAppStore = create<AppState>()((set, get) => ({
  api: "unknown",
  apiMessage: null,
  retryNonce: 0,
  meta: null,

  ...EMPTY_PLOT_STATE,
  plotRevision: 0,
  drawMode: "idle",
  drawNotice: null,
  restorePoint: null,
  autoFrontage: false,

  buildingType: "condominium",
  options: { ...DEFAULT_OPTIONS },

  origin: DEMO_CENTER,
  mapCentre: DEMO_CENTER,
  context: null,
  contextStatus: "idle",
  contextMessage: null,

  view: "split",
  basemap: "satellite",
  showZoning: true,
  layers: {
    surroundings: true,
    roads: true,
    setbacks: true,
    envelope: true,
    concept: true,
    heightPlane: false,
    labels: true,
  },
  frameNonce: 0,

  setApi: (api, apiMessage = null) => {
    const state = get();
    if (state.api === api && state.apiMessage === apiMessage) return;
    set({ api, apiMessage });
  },
  retry: () => set((s) => ({ retryNonce: s.retryNonce + 1 })),
  setMeta: (meta) => set({ meta }),

  startDrawing: () =>
    set((s) => ({
      ...EMPTY_PLOT_STATE,
      // With no plot to save, an earlier Clear stays undoable.
      restorePoint: s.plot ? { from: "redraw", snapshot: snapshotOf(s) } : s.restorePoint,
      drawMode: "drawing",
      drawNotice: null,
      plotRevision: s.plot ? s.plotRevision + 1 : s.plotRevision,
      view: s.view === "3d" ? "split" : s.view,
    })),
  cancelDrawing: () =>
    set((s) =>
      s.restorePoint?.from === "redraw"
        ? restored(s, s.restorePoint)
        : { drawMode: s.plot ? "editing" : "idle", drawNotice: null },
    ),
  setDrawNotice: (drawNotice) => {
    if (get().drawNotice !== drawNotice) set({ drawNotice });
  },

  setPlotFromMap: (ring, { live, created }) => {
    const state = get();
    const issue = validateRing(ring);
    if (created) {
      set({
        ...EMPTY_PLOT_STATE,
        restorePoint: null,
        plot: ring,
        plotIssue: issue,
        drawMode: "editing",
        drawNotice: null,
        autoFrontage: true,
        frameNonce: state.frameNonce + 1,
      });
      return;
    }
    const previous = state.plot;
    let frontages = state.frontages;
    if (previous && previous.length !== ring.length) {
      frontages = frontages.map((f) => ({
        ...f,
        edgeIndices: remapEdgeIndices(previous, ring, f.edgeIndices),
      }));
    }
    set({
      plot: ring,
      plotIssue: issue,
      liveEdit: live,
      frontages,
      drawMode: "editing",
      hoveredEdge: null,
    });
  },

  replacePlot: (ring, frontage = null) => {
    const edges = (frontage?.edge_indices ?? []).filter(
      (i) => Number.isInteger(i) && i >= 0 && i < ring.length,
    );
    const preset =
      frontage && edges.length
        ? [
            newFrontage({
              edgeIndices: edges,
              widthM: frontage.road_width_m,
              widthSource: frontage.width_source,
              roadName: frontage.road_name,
            }),
          ]
        : [];
    set((s) => ({
      ...EMPTY_PLOT_STATE,
      restorePoint: null,
      plot: ring,
      plotIssue: validateRing(ring),
      plotRevision: s.plotRevision + 1,
      drawMode: "editing",
      drawNotice: null,
      frontages: preset,
      autoFrontage: preset.length === 0,
      frameNonce: s.frameNonce + 1,
    }));
  },

  clearPlot: () =>
    set((s) => ({
      ...EMPTY_PLOT_STATE,
      restorePoint: s.plot ? { from: "clear", snapshot: snapshotOf(s) } : s.restorePoint,
      plotRevision: s.plotRevision + 1,
      drawMode: "idle",
      drawNotice: null,
      autoFrontage: false,
    })),

  restorePlot: () =>
    set((s) => (s.restorePoint && !s.plot ? restored(s, s.restorePoint) : {})),

  hydrate: (shared) =>
    set((s) => ({
      ...EMPTY_PLOT_STATE,
      restorePoint: null,
      plot: shared.plot,
      plotIssue: validateRing(shared.plot),
      plotRevision: s.plotRevision + 1,
      drawMode: "editing",
      drawNotice: null,
      // A width from a link is unconfirmed until the register agrees (see setCandidates).
      frontages: shared.frontages.map((f) =>
        newFrontage({
          edgeIndices: [...f.edgeIndices],
          widthM: f.widthM,
          widthSource: "user",
          roadName: f.roadName,
        }),
      ),
      autoFrontage: false,
      buildingType: shared.buildingType,
      options: { ...shared.options },
      frameNonce: s.frameNonce + 1,
    })),

  setLiveEdit: (liveEdit) => {
    if (get().liveEdit !== liveEdit) set({ liveEdit });
  },

  toggleEdge: (edgeIndex) => {
    const state = get();
    if (!state.plot || edgeIndex < 0 || edgeIndex >= state.plot.length) return;
    let frontages = state.frontages.map((f) => ({ ...f, edgeIndices: [...f.edgeIndices] }));
    let active = Math.min(state.activeFrontage, Math.max(frontages.length - 1, 0));
    const owner = frontages.findIndex((f) => f.edgeIndices.includes(edgeIndex));

    if (owner >= 0 && (owner === active || frontages.length === 1)) {
      // Unmark.
      frontages[owner].edgeIndices = frontages[owner].edgeIndices.filter((i) => i !== edgeIndex);
    } else {
      if (!frontages.length) {
        const suggestion = state.candidates.find((c) =>
          c.suggested_edge_indices.includes(edgeIndex),
        );
        frontages = [newFrontage(suggestion ? candidateFields(suggestion) : {})];
        active = 0;
      }
      if (owner >= 0) {
        frontages[owner].edgeIndices = frontages[owner].edgeIndices.filter((i) => i !== edgeIndex);
      }
      frontages[active].edgeIndices = [...frontages[active].edgeIndices, edgeIndex].sort(
        (a, b) => a - b,
      );
    }
    set({ frontages, activeFrontage: active, autoFrontage: false });
  },

  setHoveredEdge: (hoveredEdge) => {
    if (get().hoveredEdge !== hoveredEdge) set({ hoveredEdge });
  },

  setActiveFrontage: (index) => {
    const count = get().frontages.length;
    set({ activeFrontage: Math.max(0, Math.min(index, count - 1)) });
  },

  addFrontage: () => {
    const { frontages } = get();
    if (frontages.length >= MAX_FRONTAGES) return;
    set({
      frontages: [...frontages, newFrontage()],
      activeFrontage: frontages.length,
      autoFrontage: false,
    });
  },

  removeFrontage: (index) => {
    const frontages = get().frontages.filter((_, i) => i !== index);
    set({
      frontages,
      activeFrontage: Math.max(0, Math.min(get().activeFrontage, frontages.length - 1)),
      autoFrontage: false,
    });
  },

  setFrontageWidth: (index, widthM) => {
    const frontages = get().frontages.map((f, i) =>
      i === index ? { ...f, widthM: snapRoadWidth(widthM), widthSource: "user" as const } : f,
    );
    set({ frontages });
  },

  setFrontageName: (index, name) => {
    const trimmed = name.trim();
    const frontages = get().frontages.map((f, i) =>
      i === index
        ? // No longer a register road, so its width is no longer the register's.
          { ...f, roadName: trimmed ? name : null, roadId: null, widthSource: "user" as const }
        : f,
    );
    set({ frontages });
  },

  applyCandidate: (index, candidate) => {
    const state = get();
    let frontages = state.frontages.map((f) => ({ ...f }));
    if (!frontages.length) frontages = [newFrontage()];
    const target = Math.max(0, Math.min(index, frontages.length - 1));
    const taken = new Set(
      frontages.filter((_, i) => i !== target).flatMap((f) => f.edgeIndices),
    );
    const n = state.plot?.length ?? 0;
    const suggested = candidate.suggested_edge_indices.filter(
      (i) => i >= 0 && i < n && !taken.has(i),
    );
    const current = frontages[target];
    frontages[target] = {
      ...current,
      ...candidateFields(candidate),
      edgeIndices: current.edgeIndices.length ? current.edgeIndices : suggested,
    };
    set({ frontages, activeFrontage: target, autoFrontage: false });
  },

  setCandidates: (candidates, candidatesNote, ok = true) => {
    const state = get();
    const patch: Partial<AppState> = { candidates, candidatesNote, candidatesStatus: "ready" };
    if (state.autoFrontage && state.plot && !state.frontages.length) {
      const n = state.plot.length;
      const best = candidates.find((c) =>
        c.suggested_edge_indices.some((i) => i >= 0 && i < n),
      );
      if (best) {
        patch.frontages = [
          newFrontage({
            ...candidateFields(best),
            edgeIndices: best.suggested_edge_indices.filter((i) => i >= 0 && i < n),
          }),
        ];
        patch.activeFrontage = 0;
      }
    }
    if (!patch.frontages) {
      // A road chosen by name (a sample plot) is tied to its register entry once known.
      let linked = false;
      const frontages = state.frontages.map((f) => {
        if (f.roadId !== null) {
          // The plot has moved away from this road: keep the figures the user
          // sees, but stop presenting them as the register's.
          if (!ok || candidates.some((c) => c.road_id === f.roadId)) return f;
          linked = true;
          return { ...f, roadId: null, widthSource: "user" as const };
        }
        if (!f.roadName) return f;
        // One name can be listed at several widths; prefer the entry that agrees.
        const sameName = candidates.filter((c) => c.name_th === f.roadName);
        const match = sameName.find((c) => c.row_width_m === f.widthM) ?? sameName[0];
        if (!match) return f;
        linked = true;
        // The register confirms a width only when it is the same figure.
        const confirmed = match.row_width_m === f.widthM;
        return {
          ...f,
          roadId: match.road_id,
          widthSource: confirmed ? ("bma_register" as const) : f.widthSource,
        };
      });
      if (linked) patch.frontages = frontages;
    }
    patch.autoFrontage = false;
    set(patch);
  },
  setCandidatesStatus: (candidatesStatus) => set({ candidatesStatus }),

  setBuildingType: (buildingType) => set({ buildingType }),
  setOptions: (patch) => set((s) => ({ options: { ...s.options, ...patch } })),
  resetOptions: () => set({ options: { ...DEFAULT_OPTIONS } }),

  setOrigin: (origin) => {
    const current = get().origin;
    if (current.lon === origin.lon && current.lat === origin.lat) return;
    set({ origin });
  },
  setMapCentre: (mapCentre) => set({ mapCentre }),
  setContext: (context) => set({ context, contextStatus: "ready", contextMessage: null }),
  setContextStatus: (contextStatus, contextMessage = null) =>
    set({ contextStatus, contextMessage }),

  setAnalysis: (analysis) => {
    const state = get();
    if (!state.plot) return; // the plot was cleared while the request was in flight
    const { envelope, concept } = pickSelection(
      analysis,
      state.selectedEnvelope,
      state.selectedConcept,
    );
    set({
      analysis,
      analysisStatus: "ready",
      analysisMessage: null,
      selectedEnvelope: envelope,
      selectedConcept: concept,
    });
  },
  setAnalysisStatus: (analysisStatus, analysisMessage = null) => {
    const state = get();
    if (state.analysisStatus === analysisStatus && state.analysisMessage === analysisMessage) {
      return;
    }
    set({ analysisStatus, analysisMessage });
  },
  setZoneLookup: (zoneLookup) => set({ zoneLookup }),

  selectEnvelope: (id) => {
    const state = get();
    const concepts = state.analysis?.concepts ?? [];
    const current = concepts.find((c) => c.id === state.selectedConcept);
    const match =
      current?.envelope_id === id ? current : concepts.find((c) => c.envelope_id === id);
    set({ selectedEnvelope: id, selectedConcept: match?.id ?? state.selectedConcept });
  },
  selectConcept: (id) => {
    const state = get();
    const concept = (state.analysis?.concepts ?? []).find((c) => c.id === id);
    if (!concept) return;
    const envelope = (state.analysis?.envelopes ?? []).find(
      (e) => e.id === concept.envelope_id,
    );
    set({
      selectedConcept: id,
      selectedEnvelope: envelope ? envelope.id : state.selectedEnvelope,
    });
  },

  setView: (view) => set({ view }),
  setBasemap: (basemap) => set({ basemap }),
  setShowZoning: (showZoning) => set({ showZoning }),
  toggleLayer: (layer) =>
    set((s) => ({ layers: { ...s.layers, [layer]: !s.layers[layer] } })),
  requestFrame: () => set((s) => ({ frameNonce: s.frameNonce + 1 })),
}));
