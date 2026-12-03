"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { Component, type ReactNode, useEffect, useMemo, useRef } from "react";
import type { DirectionalLight } from "three";

import { PALETTE } from "@/lib/palette";
import { useAppStore } from "@/lib/store";

import {
  ConceptMassing,
  DimensionLabels,
  EnvelopeVolume,
  HeightPlane,
  ModelledRoad,
  PlotLayer,
  type SceneEdge,
  SetbackZones,
  sceneEdgesFromSite,
} from "./analysis-layers";
import { CameraRig, FOV_DEG, type FrameTarget } from "./camera-rig";
import { localToThree } from "./geometry/coords";
import { focusOf, useAnalysisOffset, usePlotInScene, useSceneOrigin } from "./scene-frame";
import { SceneOverlay } from "./scene-overlay";
import { ContextRoads, Surroundings } from "./surroundings";

/** Half-width of the area around the plot that receives shadows. */
const SHADOW_RANGE_M = 300;

function Lights({ x, y }: { x: number; y: number }) {
  const light = useRef<DirectionalLight | null>(null);
  const [tx, ty, tz] = localToThree(x, y, 0);
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(tx, ty, tz);
    l.target.updateMatrixWorld();
  }, [tx, ty, tz]);
  return (
    <>
      <hemisphereLight args={["#ffffff", "#cfc8ba", 1.05]} />
      <ambientLight intensity={0.25} />
      <directionalLight
        ref={light}
        position={[tx - 300, 260, tz + 190]}
        intensity={2.4}
        color="#fff6e8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
        shadow-camera-left={-SHADOW_RANGE_M}
        shadow-camera-right={SHADOW_RANGE_M}
        shadow-camera-top={SHADOW_RANGE_M}
        shadow-camera-bottom={-SHADOW_RANGE_M}
        shadow-camera-near={10}
        shadow-camera-far={1000}
      />
    </>
  );
}

function Ground({ x, y }: { x: number; y: number }) {
  return (
    <mesh position={localToThree(x, y, -0.02)} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[4000, 64]} />
      <meshStandardMaterial color={PALETTE.ground} roughness={1} />
    </mesh>
  );
}

/** Re-renders the on-demand canvas whenever something the scene shows has changed. */
function Invalidator({ token }: { token: unknown }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, token]);
  return null;
}

function SceneContents() {
  const context = useAppStore((s) => s.context);
  const analysis = useAppStore((s) => s.analysis);
  const selectedEnvelope = useAppStore((s) => s.selectedEnvelope);
  const selectedConcept = useAppStore((s) => s.selectedConcept);
  const layers = useAppStore((s) => s.layers);
  const frameNonce = useAppStore((s) => s.frameNonce);
  const hoveredEdge = useAppStore((s) => s.hoveredEdge);
  const plot = useAppStore((s) => s.plot);
  const frontages = useAppStore((s) => s.frontages);

  const sceneOrigin = useSceneOrigin();
  const [dx, dy] = useAnalysisOffset();
  const plotInScene = usePlotInScene();

  const site = analysis?.site ?? null;
  const envelope = analysis?.envelopes?.find((e) => e.id === selectedEnvelope) ?? null;
  const concept = analysis?.concepts?.find((c) => c.id === selectedConcept) ?? null;
  const constraints = analysis?.constraints ?? null;

  const siteEdges = site?.edges;
  const analysisEdges = useMemo(() => (siteEdges ? sceneEdgesFromSite(siteEdges) : []), [siteEdges]);

  // Before a result exists the outline is projected on the client, for display only.
  const fallbackEdges = useMemo<SceneEdge[]>(() => {
    if (!plotInScene || plotInScene.fromAnalysis) return [];
    const ring = plotInScene.polygon[0];
    const owner = new Map<number, number>();
    frontages.forEach((f, fi) => f.edgeIndices.forEach((i) => owner.set(i, fi)));
    return ring.map((a, index) => ({
      a,
      b: ring[(index + 1) % ring.length],
      index,
      kind: owner.has(index) ? ("road" as const) : ("boundary" as const),
      frontage: owner.get(index) ?? -1,
    }));
  }, [plotInScene, frontages]);

  const focus = useMemo(() => focusOf(plotInScene?.polygon), [plotInScene]);
  const height = Math.max(
    layers.envelope && envelope?.mesh.indices.length ? envelope.peak_height_m : 0,
    concept?.metrics.height_m ?? 0,
  );
  const frameTarget = useMemo<FrameTarget>(
    () => ({ focus, height: Math.min(Number.isFinite(height) ? height : 0, 160) }),
    [focus, height],
  );

  const analysisPosition = localToThree(dx, dy, 0);
  const sitePlot = site?.plot_local;

  return (
    <>
      <Lights x={focus.x} y={focus.y} />
      <Ground x={focus.x} y={focus.y} />
      {context ? (
        <>
          <Surroundings
            context={context}
            plot={plotInScene?.polygon ?? null}
            visible={layers.surroundings}
          />
          <ContextRoads context={context} visible={layers.roads} />
        </>
      ) : null}

      {plot && plotInScene && !plotInScene.fromAnalysis ? (
        <PlotLayer polygon={plotInScene.polygon} edges={fallbackEdges} hoveredEdge={hoveredEdge} />
      ) : null}

      {site && sitePlot ? (
        <group position={analysisPosition}>
          <PlotLayer polygon={sitePlot} edges={analysisEdges} hoveredEdge={hoveredEdge} />
          {layers.roads ? (
            <ModelledRoad
              surface={constraints?.road_surface_local}
              frontages={site.frontages}
              showLabels={layers.labels}
            />
          ) : null}
          {layers.setbacks ? (
            <SetbackZones
              road={envelope?.road_setback_zones_local ?? constraints?.road_setback_zones_local}
              boundary={
                envelope?.boundary_setback_zones_local ?? constraints?.boundary_setback_zones_local
              }
            />
          ) : null}
          {layers.concept && concept ? <ConceptMassing concept={concept} /> : null}
          {layers.envelope && envelope ? <EnvelopeVolume envelope={envelope} /> : null}
          {layers.heightPlane && constraints?.height_plane ? (
            <HeightPlane mesh={constraints.height_plane} />
          ) : null}
          {layers.labels ? (
            <DimensionLabels
              envelope={layers.envelope ? envelope : null}
              concept={layers.concept ? concept : null}
              edges={layers.setbacks ? analysisEdges : []}
            />
          ) : null}
        </group>
      ) : null}

      <CameraRig
        frameNonce={frameNonce}
        frameTarget={frameTarget}
        heightKnown={Boolean(site) && height > 0}
        sceneOrigin={sceneOrigin}
      />
      <Invalidator
        token={[context, analysis, selectedEnvelope, selectedConcept, layers, hoveredEdge, plotInScene]}
      />
    </>
  );
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    if (this.state.failed) {
      return (
        <div className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-muted-foreground">
          <div>
            <p className="font-medium text-foreground">The 3D view could not start.</p>
            <p className="mt-1">
              Your browser may have WebGL switched off. The map and the results still work.
            </p>
            <button
              type="button"
              className="mt-3 rounded-md border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
              onClick={() => this.setState({ failed: false })}
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function SceneView() {
  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ background: PALETTE.sky }}
      data-testid="scene"
    >
      <SceneBoundary>
        <Canvas
          shadows="percentage"
          frameloop="demand"
          dpr={[1, 1.75]}
          camera={{ fov: FOV_DEG, near: 2, far: 9000, position: [-280, 290, 440] }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
        >
          <color attach="background" args={[PALETTE.sky]} />
          <fog attach="fog" args={[PALETTE.sky, 650, 2600]} />
          <SceneContents />
        </Canvas>
      </SceneBoundary>
      <SceneOverlay />
    </div>
  );
}
