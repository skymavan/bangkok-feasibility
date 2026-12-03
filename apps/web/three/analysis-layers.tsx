"use client";

import { Html, Line } from "@react-three/drei";
import { useMemo } from "react";
import { BufferAttribute, BufferGeometry, Color, DoubleSide, EdgesGeometry } from "three";

import type {
  Concept,
  ConstraintLayers,
  EdgeInfo,
  Envelope,
  FrontageInfo,
  LocalMultiPolygon,
  LocalPolygon,
  Mesh as ApiMesh,
} from "@/lib/api/types";
import { PALETTE } from "@/lib/palette";
import { formatCompact, formatHeightLimit } from "@/lib/units";

import {
  type Prism,
  type RGB,
  buildFlat,
  buildPrisms,
  floorLineSegments,
  meshToData,
} from "./geometry/builders";
import { type Vec3, localToThree } from "./geometry/coords";
import { HatchMaterial } from "./hatch-material";
import { toBufferGeometry, useDisposable } from "./use-geometry";

function rgb(hex: string, lighten = 0): RGB {
  const c = new Color(hex);
  if (lighten) c.lerp(new Color("#ffffff"), lighten);
  return [c.r, c.g, c.b];
}

function finitePoint(p: number[] | undefined): p is number[] {
  return !!p && Number.isFinite(p[0]) && Number.isFinite(p[1]);
}

function lineLength(line: number[][]): number {
  let total = 0;
  for (let i = 1; i < line.length; i++) {
    total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  }
  return total;
}

/** Arc length along the polyline of its point closest to p. */
function nearestStation(line: number[][], p: number[]): number {
  let best = 0;
  let bestDistance = Infinity;
  let walked = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length2 = dx * dx + dy * dy;
    const t = length2 > 0 ? Math.min(Math.max(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2, 0), 1) : 0;
    const distance = Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
    const length = Math.sqrt(length2);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = walked + length * t;
    }
    walked += length;
  }
  return best;
}

/** The part of a polyline between arc lengths s0 and s1. */
function subLine(line: number[][], s0: number, s1: number): number[][] {
  const out: number[][] = [];
  let walked = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const start = walked;
    const end = walked + length;
    walked = end;
    if (length <= 0 || end < s0 || start > s1) continue;
    const t0 = Math.max((s0 - start) / length, 0);
    const t1 = Math.min((s1 - start) / length, 1);
    if (!out.length) out.push([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]);
    out.push([a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]);
  }
  return out;
}

/** How far past the ends of the frontage the modelled road lines are drawn. */
const ROAD_LINE_OVERRUN_M = 22;

/** Trims a long road line to the stretch in front of the plot. */
function nearFrontage(line: number[][], frontage: number[][]): number[][] {
  if (line.length < 2 || frontage.length < 2) return line;
  const stations = frontage.map((p) => nearestStation(line, p));
  const s0 = Math.min(...stations) - ROAD_LINE_OVERRUN_M;
  const s1 = Math.max(...stations) + ROAD_LINE_OVERRUN_M;
  return subLine(line, Math.max(s0, 0), Math.min(s1, lineLength(line)));
}

// ----------------------------------------------------------------- plot

export interface SceneEdge {
  a: number[];
  b: number[];
  kind: "road" | "boundary";
  frontage: number;
  index: number;
}

export function sceneEdgesFromSite(edges: readonly EdgeInfo[]): SceneEdge[] {
  return edges
    .filter((e) => finitePoint(e.a_local) && finitePoint(e.b_local))
    .map((e) => ({
      a: e.a_local,
      b: e.b_local,
      kind: e.kind,
      frontage: e.frontage_index ?? -1,
      index: e.index,
    }));
}

export function PlotLayer({
  polygon,
  edges,
  hoveredEdge,
}: {
  polygon: LocalPolygon;
  edges: readonly SceneEdge[];
  hoveredEdge: number | null;
}) {
  const fill = useDisposable(useMemo(() => toBufferGeometry(buildFlat([polygon], 0.06)), [polygon]));
  return (
    <group>
      <mesh geometry={fill} receiveShadow renderOrder={1}>
        <meshStandardMaterial
          color={PALETTE.plotFill}
          transparent
          opacity={0.14}
          roughness={1}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      {edges.map((edge) => {
        const road = edge.kind === "road";
        const hovered = hoveredEdge === edge.index;
        return (
          <Line
            key={`${edge.index}:${edge.a[0]}:${edge.a[1]}:${edge.b[0]}:${edge.b[1]}`}
            points={[localToThree(edge.a[0], edge.a[1], 0.2), localToThree(edge.b[0], edge.b[1], 0.2)]}
            color={road ? (edge.frontage === 1 ? PALETTE.roadSecond : PALETTE.road) : PALETTE.boundary}
            lineWidth={(road ? 4.5 : 2.2) + (hovered ? 2.5 : 0)}
            renderOrder={5}
          />
        );
      })}
    </group>
  );
}

// ------------------------------------------------------ ground overlays

function FlatFill({
  polygons,
  z,
  children,
  renderOrder = 2,
}: {
  polygons: LocalMultiPolygon | null | undefined;
  z: number;
  children: React.ReactNode;
  renderOrder?: number;
}) {
  const geometry = useDisposable(useMemo(() => toBufferGeometry(buildFlat(polygons, z)), [polygons, z]));
  if (!polygons?.length) return null;
  return (
    <mesh geometry={geometry} renderOrder={renderOrder}>
      {children}
    </mesh>
  );
}

export function SetbackZones({
  road,
  boundary,
}: {
  road: LocalMultiPolygon | null | undefined;
  boundary: LocalMultiPolygon | null | undefined;
}) {
  return (
    <group>
      <FlatFill polygons={boundary} z={0.1}>
        <HatchMaterial color={PALETTE.boundarySetback} direction={-1} />
      </FlatFill>
      <FlatFill polygons={road} z={0.12}>
        <HatchMaterial color={PALETTE.roadSetback} direction={1} />
      </FlatFill>
    </group>
  );
}

/** The road in front of the plot as the engine modelled it: strip, centreline, far side. */
export function ModelledRoad({
  surface,
  frontages,
  showLabels,
}: {
  surface: ConstraintLayers["road_surface_local"] | null | undefined;
  frontages: readonly FrontageInfo[];
  showLabels: boolean;
}) {
  return (
    <group>
      <FlatFill polygons={surface} z={0.05} renderOrder={1}>
        <meshStandardMaterial
          color={PALETTE.roadSurface}
          roughness={1}
          transparent
          opacity={0.9}
          polygonOffset
          polygonOffsetFactor={-1.5}
          polygonOffsetUnits={-1.5}
        />
      </FlatFill>
      {frontages.map((f) => {
        const front = (f.line_local ?? []).filter(finitePoint);
        const centre = nearFrontage((f.centreline_local ?? []).filter(finitePoint), front);
        const far = nearFrontage((f.far_side_local ?? []).filter(finitePoint), front);
        const labelAt =
          centre.length >= 2 ? subLine(centre, lineLength(centre) * 0.7, Infinity)[0] : null;
        return (
          <group key={f.index}>
            {centre.length >= 2 ? (
              <Line
                points={centre.map((p) => localToThree(p[0], p[1], 0.14))}
                color="#ffffff"
                lineWidth={1.5}
                dashed
                dashSize={2.2}
                gapSize={1.6}
                renderOrder={4}
              />
            ) : null}
            {far.length >= 2 ? (
              <Line
                points={far.map((p) => localToThree(p[0], p[1], 0.14))}
                color={PALETTE.road}
                lineWidth={1.5}
                transparent
                opacity={0.75}
                renderOrder={4}
              />
            ) : null}
            {showLabels && labelAt ? (
              <Html
                position={localToThree(labelAt[0], labelAt[1], 0.3)}
                center
                zIndexRange={[20, 0]}
                className="scene-label scene-label-road"
              >
                {f.road_name ? `${f.road_name} · ` : ""}
                road {formatCompact(f.road_width_m, 1)} m{f.is_governing ? " · sets height" : ""}
              </Html>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

// -------------------------------------------------------------- envelope

function meshGeometry(mesh: ApiMesh | null | undefined): BufferGeometry {
  const data = meshToData(mesh);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(data.positions, 3));
  geometry.setIndex(new BufferAttribute(data.indices, 1));
  if (data.positions.length) {
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  return geometry;
}

export function EnvelopeVolume({ envelope }: { envelope: Envelope }) {
  const mesh = envelope.mesh;
  const geometry = useDisposable(useMemo(() => meshGeometry(mesh), [mesh]));
  const edges = useDisposable(useMemo(() => new EdgesGeometry(geometry, 14), [geometry]));
  const empty = !mesh?.indices?.length;
  if (empty) return null;
  const dimmed = !envelope.available;
  return (
    <group>
      <mesh geometry={geometry} renderOrder={8}>
        <meshPhysicalMaterial
          color={dimmed ? "#9aa0aa" : PALETTE.envelope}
          transparent
          opacity={dimmed ? 0.1 : 0.16}
          roughness={0.15}
          metalness={0}
          flatShading
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <lineSegments geometry={edges} renderOrder={9}>
        <lineBasicMaterial
          color={dimmed ? "#6b7280" : PALETTE.envelopeEdge}
          transparent
          opacity={dimmed ? 0.5 : 0.85}
        />
      </lineSegments>
    </group>
  );
}

export function HeightPlane({ mesh }: { mesh: ApiMesh }) {
  const geometry = useDisposable(useMemo(() => meshGeometry(mesh), [mesh]));
  const edges = useDisposable(useMemo(() => new EdgesGeometry(geometry, 1), [geometry]));
  if (!mesh.indices?.length) return null;
  return (
    <group>
      <mesh geometry={geometry} renderOrder={10}>
        <meshBasicMaterial
          color={PALETTE.heightPlane}
          transparent
          opacity={0.1}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <lineSegments geometry={edges} renderOrder={11}>
        <lineBasicMaterial color={PALETTE.heightPlane} transparent opacity={0.55} />
      </lineSegments>
    </group>
  );
}

// --------------------------------------------------------------- concept

const USE_COLOURS: Record<string, { wall: RGB; roof: RGB }> = {
  residential: { wall: rgb(PALETTE.residential), roof: rgb(PALETTE.residential, 0.25) },
  parking: { wall: rgb(PALETTE.parking), roof: rgb(PALETTE.parking, 0.25) },
  lobby: { wall: rgb(PALETTE.lobby), roof: rgb(PALETTE.lobby, 0.25) },
};

export function ConceptMassing({ concept }: { concept: Concept }) {
  const floors = concept.floors;
  const geometry = useDisposable(useMemo(() => {
    const prisms: Prism[] = [];
    for (const floor of floors) {
      const colours = USE_COLOURS[floor.use] ?? USE_COLOURS.residential;
      for (const polygon of floor.polygons_local ?? []) {
        prisms.push({
          polygon,
          z0: floor.z0,
          z1: floor.z1,
          wallColor: colours.wall,
          roofColor: colours.roof,
        });
      }
    }
    return toBufferGeometry(buildPrisms(prisms));
  }, [floors]));

  const lines = useDisposable(useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(floorLineSegments(floors), 3));
    return g;
  }, [floors]));

  if (!floors.length) return null;
  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow renderOrder={3}>
        <meshStandardMaterial
          vertexColors
          roughness={0.75}
          metalness={0}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>
      <lineSegments geometry={lines} renderOrder={4}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.85} />
      </lineSegments>
    </group>
  );
}

// ---------------------------------------------------------------- labels

function between(a: number[], b: number[], t: number, z: number): Vec3 {
  return localToThree(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z);
}

/** Dimension labels. Every figure is the backend's; only the placement is chosen here. */
export function DimensionLabels({
  envelope,
  concept,
  edges,
}: {
  envelope: Envelope | null;
  concept: Concept | null;
  edges: readonly SceneEdge[];
}) {
  const envelopeMesh = envelope?.mesh;
  const peak = useMemo(() => meshToData(envelopeMesh).peak, [envelopeMesh]);

  const conceptTop = useMemo(() => {
    if (!concept) return null;
    let top: { z: number; x: number; y: number } | null = null;
    for (const floor of concept.floors) {
      const first = floor.polygons_local?.[0]?.[0]?.[0];
      if (!finitePoint(first) || !Number.isFinite(floor.z1)) continue;
      if (!top || floor.z1 > top.z) top = { z: floor.z1, x: first[0], y: first[1] };
    }
    return top;
  }, [concept]);

  const longestBoundary = useMemo(() => {
    let best: SceneEdge | null = null;
    let bestLength = 0;
    for (const e of edges) {
      if (e.kind !== "boundary") continue;
      const length = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      if (length > bestLength) {
        best = e;
        bestLength = length;
      }
    }
    return best;
  }, [edges]);

  const roadEdges = useMemo(() => {
    const first = new Map<number, SceneEdge>();
    for (const e of edges) {
      if (e.kind === "road" && e.frontage >= 0 && !first.has(e.frontage)) first.set(e.frontage, e);
    }
    return [...first.entries()];
  }, [edges]);

  return (
    <group>
      {envelope && peak && envelope.mesh.indices.length ? (
        <>
          <Line
            points={[localToThree(peak[0], peak[1], 0), localToThree(peak[0], peak[1], peak[2])]}
            color={PALETTE.envelopeEdge}
            lineWidth={1}
            dashed
            dashSize={1.2}
            gapSize={0.9}
            transparent
            opacity={0.7}
          />
          <Html
            position={localToThree(peak[0], peak[1], peak[2])}
            center
            zIndexRange={[20, 0]}
            className="scene-label scene-label-envelope"
            style={{ transform: "translate(-50%, -170%)" }}
          >
            Envelope peak {formatHeightLimit(envelope.peak_height_m)}
          </Html>
        </>
      ) : null}
      {concept && conceptTop ? (
        <Html
          position={localToThree(conceptTop.x, conceptTop.y, conceptTop.z)}
          center
          zIndexRange={[20, 0]}
          className="scene-label scene-label-concept"
          style={{ transform: "translate(-50%, -170%)" }}
        >
          {concept.name} · {formatCompact(concept.metrics.height_m, 1)} m
        </Html>
      ) : null}
      {envelope
        ? roadEdges.map(([frontage, edge]) => {
            const setback = envelope.road_setback_m?.[frontage];
            if (typeof setback !== "number") return null;
            return (
              <Html
                key={`road-${frontage}`}
                position={between(edge.a, edge.b, 0.28, 0.4)}
                center
                zIndexRange={[20, 0]}
                className="scene-label scene-label-setback-road"
              >
                Road setback {formatCompact(setback, 2)} m
              </Html>
            );
          })
        : null}
      {envelope && longestBoundary ? (
        <Html
          position={between(longestBoundary.a, longestBoundary.b, 0.5, 0.4)}
          center
          zIndexRange={[20, 0]}
          className="scene-label scene-label-setback-boundary"
        >
          Boundary setback {formatCompact(envelope.boundary_setback_m, 2)} m
        </Html>
      ) : null}
    </group>
  );
}
