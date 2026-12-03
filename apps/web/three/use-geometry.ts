"use client";

import { useEffect } from "react";
import { BufferAttribute, BufferGeometry } from "three";

import type { GeometryData } from "./geometry/builders";

export function toBufferGeometry(data: GeometryData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(data.positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(data.normals, 3));
  if (data.colors) geometry.setAttribute("color", new BufferAttribute(data.colors, 3));
  geometry.setIndex(new BufferAttribute(data.indices, 1));
  if (data.positions.length) geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Frees a memoised three.js resource when it is replaced or unmounted.
 * (three.js re-uploads a disposed geometry if it is drawn again, so the
 * double effect run of React's development mode is harmless.)
 */
export function useDisposable<T extends { dispose: () => void }>(value: T): T {
  useEffect(() => () => value.dispose(), [value]);
  return value;
}
