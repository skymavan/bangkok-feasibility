import { describe, expect, it } from "vitest";

import type { Ring } from "@/lib/plot";
import { DEFAULT_OPTIONS } from "@/lib/request";
import { type SharedStudy, decodeShare, encodeShare } from "@/lib/share";

const RING: Ring = [
  [100.606, 13.7888],
  [100.6064, 13.7888],
  [100.6064, 13.7893],
  [100.606, 13.7893],
];

const STUDY: SharedStudy = {
  plot: RING,
  frontages: [{ edgeIndices: [0], widthM: 10, roadName: "ซอยลาดพร้าว 71" }],
  buildingType: "condominium",
  options: { ...DEFAULT_OPTIONS, count_parking_in_far: false, floor_to_floor_m: 3.4 },
};

/** A hash carrying arbitrary JSON, as an attacker or a truncated paste would produce. */
function hashOf(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return `#s=${btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

const VALID = { v: 1, p: RING, r: [{ e: [0], w: 10, n: "Soi" }], t: "c", o: {} };

describe("share link", () => {
  it("round-trips a study, Thai road name included", () => {
    expect(decodeShare(`#${encodeShare(STUDY)}`)).toEqual(STUDY);
  });

  it("round-trips a plot with no road and a detached house", () => {
    const study: SharedStudy = { ...STUDY, frontages: [], buildingType: "detached_house" };
    expect(decodeShare(`#${encodeShare(study)}`)).toEqual(study);
  });

  it("is URL-safe", () => {
    expect(encodeShare(STUDY)).toMatch(/^s=[A-Za-z0-9_-]+$/);
  });

  it("returns null for an empty, foreign or malformed hash", () => {
    for (const hash of ["", "#", "#limits", "#s=", "#s=!!!not-base64!!!", "#s=aGVsbG8"]) {
      expect(decodeShare(hash)).toBeNull();
    }
    expect(decodeShare(`#s=${"A".repeat(50_000)}`)).toBeNull();
  });

  it("returns null when the plot is not a valid outline", () => {
    expect(decodeShare(hashOf({ ...VALID, p: RING.slice(0, 2) }))).toBeNull();
    const bowTie = [RING[0], RING[2], RING[1], RING[3]];
    expect(decodeShare(hashOf({ ...VALID, p: bowTie }))).toBeNull();
    expect(decodeShare(hashOf({ ...VALID, p: [[0, 0], ["x", 1], [1, 1]] }))).toBeNull();
    expect(decodeShare(hashOf({ ...VALID, p: [[500, 13], [501, 13], [501, 14]] }))).toBeNull();
    expect(decodeShare(hashOf({ ...VALID, p: "nope" }))).toBeNull();
  });

  it("returns null for an unknown version or building type", () => {
    expect(decodeShare(hashOf({ ...VALID, v: 2 }))).toBeNull();
    expect(decodeShare(hashOf({ ...VALID, t: "factory" }))).toBeNull();
    expect(decodeShare(hashOf([1, 2, 3]))).toBeNull();
    expect(decodeShare(hashOf(null))).toBeNull();
  });

  it("returns null when a road is not an object with sides and a width", () => {
    expect(decodeShare(hashOf({ ...VALID, r: "x" }))).toBeNull();
    expect(decodeShare(hashOf({ ...VALID, r: [{ e: "0", w: 10 }] }))).toBeNull();
    expect(decodeShare(hashOf({ ...VALID, r: [{ e: [0], w: "wide" }] }))).toBeNull();
  });

  it("keeps values inside the ranges the inputs allow", () => {
    const decoded = decodeShare(
      hashOf({
        ...VALID,
        r: [
          { e: [0, 0, 9, -1, 1.5], w: 5000, n: "x".repeat(500) },
          { e: [0, 1], w: 7.3, n: 42 },
          { e: [2], w: 8 },
        ],
        o: { floor_to_floor_m: 99, avg_unit_area_m2: -4, conflict_policy: "anything", extra: 1 },
      }),
    );
    expect(decoded).not.toBeNull();
    // at most two roads; sides in range, whole numbers, used once
    expect(decoded?.frontages).toEqual([
      { edgeIndices: [0], widthM: 120, roadName: "x".repeat(120) },
      { edgeIndices: [1], widthM: 7.3, roadName: null },
    ]);
    expect(decoded?.options).toEqual({ ...DEFAULT_OPTIONS, floor_to_floor_m: 6, avg_unit_area_m2: 20 });
  });

  it("keeps a register width that is off the half-metre grid", () => {
    // The register lists widths such as 6.2 m; snapping one would change the figures on reload.
    const study: SharedStudy = {
      ...STUDY,
      frontages: [{ edgeIndices: [0], widthM: 6.2, roadName: "Soi" }],
    };
    expect(decodeShare(`#${encodeShare(study)}`)?.frontages[0].widthM).toBe(6.2);
    expect(decodeShare(hashOf({ ...VALID, r: [{ e: [0], w: 0.01 }] }))?.frontages[0].widthM).toBe(0.5);
  });

  it("never carries an on-site confirmation to whoever opens the link", () => {
    const confirmed: SharedStudy = {
      ...STUDY,
      options: { ...DEFAULT_OPTIONS, road_continuity_confirmed: true },
    };
    expect(decodeShare(`#${encodeShare(confirmed)}`)?.options.road_continuity_confirmed).toBe(false);
    const crafted = decodeShare(hashOf({ ...VALID, o: { road_continuity_confirmed: true } }));
    expect(crafted?.options.road_continuity_confirmed).toBe(false);
  });

  it("never carries a zone override", () => {
    const decoded = decodeShare(hashOf({ ...VALID, o: { zone_override: "พ.5" } }));
    expect(decoded?.options.zone_override).toBeNull();
  });
});
