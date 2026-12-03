/**
 * The backend's local frame is x east, y north, z up (metres).
 * three.js is y up, so: three.x = x, three.y = z, three.z = -y.
 * This is a proper rotation, so triangle winding is preserved.
 */
export type Vec3 = [number, number, number];

export function localToThree(x: number, y: number, z = 0): Vec3 {
  return [x, z, -y];
}

export function writeLocalPoint(
  out: number[] | Float32Array,
  offset: number,
  x: number,
  y: number,
  z: number,
): void {
  out[offset] = x;
  out[offset + 1] = z;
  out[offset + 2] = -y;
}

/** Converts a flat [x, y, z, ...] local array into three.js axis order. */
export function localPositionsToThree(positions: ArrayLike<number>): Float32Array {
  const count = Math.floor(positions.length / 3);
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    writeLocalPoint(out, i * 3, positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
  }
  return out;
}
