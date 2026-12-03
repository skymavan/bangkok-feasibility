"use client";

import { useMemo } from "react";
import { Color, DoubleSide } from "three";

const VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uSpacing;
uniform float uDirection;
uniform float uFill;
uniform float uLine;
varying vec3 vWorld;
void main() {
  float v = (vWorld.x + uDirection * vWorld.z) / uSpacing;
  float d = abs(fract(v) - 0.5);
  float w = fwidth(v);
  float stripe = 1.0 - smoothstep(0.16 - w, 0.16 + w, d);
  gl_FragColor = vec4(uColor, mix(uFill, uLine, stripe));
  #include <colorspace_fragment>
}`;

/** Translucent diagonal hatch in world space, so the pattern does not swim when geometry updates. */
export function HatchMaterial({
  color,
  spacing = 1.6,
  direction = 1,
  fill = 0.2,
  line = 0.6,
}: {
  color: string;
  spacing?: number;
  direction?: 1 | -1;
  fill?: number;
  line?: number;
}) {
  const uniforms = useMemo(
    () => ({
      uColor: { value: new Color(color) },
      uSpacing: { value: spacing },
      uDirection: { value: direction },
      uFill: { value: fill },
      uLine: { value: line },
    }),
    [color, spacing, direction, fill, line],
  );
  return (
    <shaderMaterial
      uniforms={uniforms}
      vertexShader={VERTEX}
      fragmentShader={FRAGMENT}
      transparent
      depthWrite={false}
      side={DoubleSide}
      polygonOffset
      polygonOffsetFactor={-2}
      polygonOffsetUnits={-2}
    />
  );
}
