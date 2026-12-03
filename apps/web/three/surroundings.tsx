"use client";

import { useEffect, useMemo } from "react";
import { BufferAttribute, Color } from "three";

import type { ContextResponse, LocalPolygon } from "@/lib/api/types";
import { PALETTE } from "@/lib/palette";

import {
  type Prism,
  type RGB,
  buildPrisms,
  buildRibbons,
  filterIndices,
} from "./geometry/builders";
import { isMostlyInside } from "./geometry/polygon";
import { toBufferGeometry, useDisposable } from "./use-geometry";

function rgb(hex: string): RGB {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
}

const WALL = rgb(PALETTE.building);
const ROOF = rgb(PALETTE.buildingRoof);
const WALL_DEFAULT = rgb(PALETTE.buildingDefault);
const ROOF_DEFAULT = rgb(PALETTE.buildingDefaultRoof);

const MIN_HEIGHT_M = 2.5;
const MAX_HEIGHT_M = 400;

/**
 * Every surrounding building in one mesh (one draw call). The geometry is
 * built once per context response. Buildings standing on the plot are taken
 * out by swapping the index buffer only, and drawn again as ghosts.
 */
export function Surroundings({
  context,
  plot,
  visible,
}: {
  context: ContextResponse;
  /** Plot polygon in the context frame, if a plot exists. */
  plot: LocalPolygon | null;
  visible: boolean;
}) {
  const buildings = context.buildings;

  const built = useMemo(() => {
    const prisms: Prism[] = buildings.map((b) => {
      const isDefault = b.height_source === "default";
      const height = Number.isFinite(b.height_m)
        ? Math.min(Math.max(b.height_m, MIN_HEIGHT_M), MAX_HEIGHT_M)
        : MIN_HEIGHT_M;
      return {
        polygon: b.polygon_local,
        z0: 0,
        z1: height,
        wallColor: isDefault ? WALL_DEFAULT : WALL,
        roofColor: isDefault ? ROOF_DEFAULT : ROOF,
      };
    });
    return { prisms, data: buildPrisms(prisms) };
  }, [buildings]);

  const geometry = useDisposable(useMemo(() => toBufferGeometry(built.data), [built]));

  const onSiteKey = useMemo(() => {
    if (!plot) return "";
    const ids: number[] = [];
    buildings.forEach((b, i) => {
      if (isMostlyInside(b.polygon_local[0] ?? [], plot)) ids.push(i);
    });
    return ids.join(",");
  }, [buildings, plot]);

  const onSite = useMemo(
    () => (onSiteKey ? onSiteKey.split(",").map(Number) : []),
    [onSiteKey],
  );

  useEffect(() => {
    const indices = filterIndices(built.data.indices, built.data.ranges, new Set(onSite));
    geometry.setIndex(new BufferAttribute(indices, 1));
  }, [geometry, built, onSite]);

  const ghostGeometry = useDisposable(useMemo(
    () =>
      toBufferGeometry(
        buildPrisms(
          onSite.map((i) => ({ ...built.prisms[i], wallColor: undefined, roofColor: undefined })),
        ),
      ),
    [built, onSite]));

  return (
    <group visible={visible}>
      <mesh geometry={geometry} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.92} metalness={0} />
      </mesh>
      {onSite.length ? (
        <mesh geometry={ghostGeometry} frustumCulled={false} renderOrder={2}>
          <meshBasicMaterial
            color={PALETTE.ghost}
            transparent
            opacity={0.16}
            depthWrite={false}
          />
        </mesh>
      ) : null}
    </group>
  );
}

const DEFAULT_ROAD_WIDTH_M = 6;

/** Registered roads as flat ribbons on the ground, in one mesh. */
export function ContextRoads({ context, visible }: { context: ContextResponse; visible: boolean }) {
  const roads = context.roads;
  const geometry = useDisposable(useMemo(
    () =>
      toBufferGeometry(
        buildRibbons(
          roads.map((r) => ({
            points: r.line_local,
            width: r.row_width_m ?? r.surface_width_m ?? DEFAULT_ROAD_WIDTH_M,
          })),
          0.04,
        ),
      ),
    [roads]));
  return (
    <mesh geometry={geometry} visible={visible} receiveShadow frustumCulled={false}>
      <meshStandardMaterial
        color={PALETTE.contextRoad}
        roughness={1}
        polygonOffset
        polygonOffsetFactor={-1}
        polygonOffsetUnits={-1}
      />
    </mesh>
  );
}
