/**
 * WGS 84 → UTM zone 47N (EPSG:32647), the metric frame the backend works in.
 *
 * The backend's "local" coordinates are UTM metres minus the scene origin, so
 * the client can place a lon/lat point in the same 3D frame (for display only)
 * and translate between two scene origins exactly.
 */

const A = 6378137;
const F = 1 / 298.257223563;
const K0 = 0.9996;
const LON0 = (99 * Math.PI) / 180;
const FALSE_EASTING = 500000;

const N = F / (2 - F);
const N2 = N * N;
const N3 = N2 * N;
const N4 = N3 * N;
const A_BAR = (A / (1 + N)) * (1 + N2 / 4 + N4 / 64);
const ALPHA = [
  N / 2 - (2 * N2) / 3 + (5 * N3) / 16,
  (13 * N2) / 48 - (3 * N3) / 5,
  (61 * N3) / 240,
];
const E_PRIME = (2 * Math.sqrt(N)) / (1 + N);

export function lonLatToUtm47(lon: number, lat: number): [number, number] {
  const phi = (lat * Math.PI) / 180;
  const lam = (lon * Math.PI) / 180 - LON0;
  const sinPhi = Math.sin(phi);
  const t = Math.sinh(Math.atanh(sinPhi) - E_PRIME * Math.atanh(E_PRIME * sinPhi));
  const xi = Math.atan2(t, Math.cos(lam));
  const eta = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
  let easting = eta;
  let northing = xi;
  for (let j = 1; j <= 3; j++) {
    const a = ALPHA[j - 1];
    easting += a * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
    northing += a * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
  }
  return [FALSE_EASTING + K0 * A_BAR * easting, K0 * A_BAR * northing];
}

export interface LonLatLike {
  lon: number;
  lat: number;
}

export interface LocalFrame {
  origin: LonLatLike;
  /** lon/lat → metres east/north of the origin. */
  toLocal: (lon: number, lat: number) => [number, number];
}

export function makeLocalFrame(origin: LonLatLike): LocalFrame {
  const [ox, oy] = lonLatToUtm47(origin.lon, origin.lat);
  return {
    origin,
    toLocal: (lon, lat) => {
      const [x, y] = lonLatToUtm47(lon, lat);
      return [x - ox, y - oy];
    },
  };
}

/**
 * Translation that moves geometry expressed relative to `from` into the frame
 * whose origin is `to`. Both frames are UTM translations, so this is exact.
 */
export function frameOffset(from: LonLatLike, to: LonLatLike): [number, number] {
  if (from.lon === to.lon && from.lat === to.lat) return [0, 0];
  const [fx, fy] = lonLatToUtm47(from.lon, from.lat);
  const [tx, ty] = lonLatToUtm47(to.lon, to.lat);
  return [fx - tx, fy - ty];
}

/** Ground distance in metres between two lon/lat points (UTM grid distance). */
export function groundDistance(a: LonLatLike, b: LonLatLike): number {
  const [ax, ay] = lonLatToUtm47(a.lon, a.lat);
  const [bx, by] = lonLatToUtm47(b.lon, b.lat);
  return Math.hypot(ax - bx, ay - by);
}
