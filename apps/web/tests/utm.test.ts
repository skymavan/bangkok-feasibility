import { describe, expect, it } from "vitest";

import { frameOffset, groundDistance, lonLatToUtm47, makeLocalFrame } from "@/lib/geo/utm";

describe("UTM zone 47N projection", () => {
  it("puts the central meridian on the false easting", () => {
    const [e, n] = lonLatToUtm47(99, 0);
    expect(e).toBeCloseTo(500000, 6);
    expect(n).toBeCloseTo(0, 6);
  });

  it("matches the backend's local frame (values from /api/context)", () => {
    // Origin 100.6062, 13.789; a road vertex the API reported at
    // lon/lat 100.6089113, 13.7858181 and local [295.516, -350.061].
    const frame = makeLocalFrame({ lon: 100.6062, lat: 13.789 });
    const [x, y] = frame.toLocal(100.6089113, 13.7858181);
    expect(x).toBeCloseTo(295.516, 1);
    expect(y).toBeCloseTo(-350.061, 1);
    // A station the API reported at local [135.872, -202.885].
    const [sx, sy] = frame.toLocal(100.607444, 13.787158);
    expect(sx).toBeCloseTo(135.872, 1);
    expect(sy).toBeCloseTo(-202.885, 1);
  });

  it("maps the origin to zero", () => {
    const frame = makeLocalFrame({ lon: 100.6062, lat: 13.789 });
    const [x, y] = frame.toLocal(100.6062, 13.789);
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeCloseTo(0, 9);
  });
});

describe("moving between scene origins", () => {
  const o1 = { lon: 100.6062, lat: 13.789 };
  const o2 = { lon: 100.6048, lat: 13.788 };

  it("is zero for the same origin", () => {
    expect(frameOffset(o1, o1)).toEqual([0, 0]);
  });

  it("re-expresses a point exactly", () => {
    const p: [number, number] = [100.6055, 13.7885];
    const inO1 = makeLocalFrame(o1).toLocal(...p);
    const inO2 = makeLocalFrame(o2).toLocal(...p);
    const [dx, dy] = frameOffset(o1, o2);
    expect(inO1[0] + dx).toBeCloseTo(inO2[0], 6);
    expect(inO1[1] + dy).toBeCloseTo(inO2[1], 6);
  });

  it("measures ground distance", () => {
    const d = groundDistance(o1, o2);
    expect(d).toBeGreaterThan(180);
    expect(d).toBeLessThan(200);
  });
});
