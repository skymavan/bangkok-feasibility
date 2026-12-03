"use client";

import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { type ComponentRef, useEffect, useRef } from "react";
import { Vector3 } from "three";

import type { LonLat } from "@/lib/api/types";
import { frameOffset } from "@/lib/geo/utm";

import type { Focus } from "./scene-frame";

const AZIMUTH = (-32 * Math.PI) / 180;
const ELEVATION = (33 * Math.PI) / 180;

export interface FrameTarget {
  focus: Focus;
  /** Tallest thing to keep in view, metres. */
  height: number;
}

export const FOV_DEG = 32;

function poseFor(
  { focus, height }: FrameTarget,
  aspect: number,
): { position: Vector3; target: Vector3 } {
  const hasPlot = focus.radius > 0;
  // Fit a sphere around the plot and its tallest volume into the narrower field of view.
  const extent = Math.max(Math.hypot(focus.radius, height * 0.6), 14);
  const halfFov = (FOV_DEG * Math.PI) / 360;
  const narrow = Math.min(halfFov, Math.atan(Math.tan(halfFov) * Math.max(aspect, 0.2)));
  const fit = (extent * 0.98) / Math.sin(narrow);
  const distance = hasPlot ? Math.min(Math.max(fit, 90), 1500) : 520;
  const target = new Vector3(focus.x, hasPlot ? Math.min(height * 0.35, 60) : 0, -focus.y);
  const horizontal = Math.cos(ELEVATION) * distance;
  const position = new Vector3(
    target.x + Math.sin(AZIMUTH) * horizontal,
    target.y + Math.sin(ELEVATION) * distance,
    target.z + Math.cos(AZIMUTH) * horizontal,
  );
  return { position, target };
}

interface Tween {
  fromPosition: Vector3;
  toPosition: Vector3;
  fromTarget: Vector3;
  toTarget: Vector3;
  start: number;
  duration: number;
}

/**
 * Orbit camera. It frames the plot only when asked (`frameNonce` changes, or
 * the first analysis for a new plot reveals its height), never on plain edits.
 * When the scene origin moves, the camera moves with it so the view holds still.
 */
export function CameraRig({
  frameNonce,
  frameTarget,
  heightKnown,
  sceneOrigin,
}: {
  frameNonce: number;
  frameTarget: FrameTarget;
  heightKnown: boolean;
  sceneOrigin: LonLat;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const aspect = size.height > 0 ? size.width / size.height : 1;
  const aspectRef = useRef(aspect);
  useEffect(() => {
    aspectRef.current = aspect;
  }, [aspect]);
  const invalidate = useThree((s) => s.invalidate);
  const tween = useRef<Tween | null>(null);
  const latest = useRef(frameTarget);
  const framedOnce = useRef(false);
  const awaitingHeight = useRef(false);
  const previousOrigin = useRef(sceneOrigin);

  useEffect(() => {
    latest.current = frameTarget;
  }, [frameTarget]);

  const moveTo = (target: FrameTarget, animate: boolean) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const pose = poseFor(target, aspectRef.current);
    if (!animate) {
      tween.current = null;
      camera.position.copy(pose.position);
      controls.target.copy(pose.target);
      controls.update();
    } else {
      tween.current = {
        fromPosition: camera.position.clone(),
        toPosition: pose.position,
        fromTarget: controls.target.clone(),
        toTarget: pose.target,
        start: performance.now(),
        duration: 550,
      };
    }
    invalidate();
  };

  // Explicit framing requests.
  useEffect(() => {
    moveTo(latest.current, framedOnce.current);
    framedOnce.current = true;
    awaitingHeight.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameNonce]);

  // Once per request: refine when the first result tells us how tall things are.
  useEffect(() => {
    if (!heightKnown || !awaitingHeight.current) return;
    awaitingHeight.current = false;
    moveTo(latest.current, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heightKnown, frameTarget]);

  // Keep the view still when the scene is re-anchored.
  useEffect(() => {
    const before = previousOrigin.current;
    previousOrigin.current = sceneOrigin;
    if (before.lon === sceneOrigin.lon && before.lat === sceneOrigin.lat) return;
    const controls = controlsRef.current;
    const [dx, dy] = frameOffset(before, sceneOrigin);
    if (!controls || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    if (Math.hypot(dx, dy) > 5000) {
      moveTo(latest.current, false);
      return;
    }
    const shift = new Vector3(dx, 0, -dy);
    camera.position.add(shift);
    controls.target.add(shift);
    if (tween.current) {
      tween.current.fromPosition.add(shift);
      tween.current.fromTarget.add(shift);
      tween.current.toPosition.add(shift);
      tween.current.toTarget.add(shift);
    }
    controls.update();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneOrigin]);

  useFrame(() => {
    const active = tween.current;
    const controls = controlsRef.current;
    if (!active || !controls) return;
    const t = Math.min((performance.now() - active.start) / active.duration, 1);
    const k = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(active.fromPosition, active.toPosition, k);
    controls.target.lerpVectors(active.fromTarget, active.toTarget, k);
    controls.update();
    if (t >= 1) tween.current = null;
    else invalidate();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.1}
      minDistance={25}
      maxDistance={1800}
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI / 2 - 0.06}
      screenSpacePanning={false}
      zoomToCursor
      onStart={() => {
        tween.current = null;
        awaitingHeight.current = false;
      }}
    />
  );
}
