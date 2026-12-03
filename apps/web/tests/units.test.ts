import { describe, expect, it } from "vitest";

import {
  formatArea,
  formatCompact,
  formatHeightLimit,
  formatMetres,
  formatNumber,
  formatPercent,
  formatThaiArea,
  formatUpTo,
  shareOfMaximum,
  toThaiArea,
} from "@/lib/units";

describe("Thai land units", () => {
  it("converts exact units", () => {
    expect(toThaiArea(1600)).toEqual({ rai: 1, ngan: 0, wah: 0 });
    expect(toThaiArea(400)).toEqual({ rai: 0, ngan: 1, wah: 0 });
    expect(toThaiArea(4)).toEqual({ rai: 0, ngan: 0, wah: 1 });
  });

  it("splits a mixed area into rai, ngan and square wah", () => {
    // 2,392.55 m² = 598.1375 sq wah = 1 rai (400) + 1 ngan (100) + 98.1 sq wah
    expect(toThaiArea(2392.55)).toEqual({ rai: 1, ngan: 1, wah: 98.1 });
    expect(formatThaiArea(2392.55)).toBe("1 rai 1 ngan 98.1 sq wah");
  });

  it("carries when rounding reaches a whole ngan or rai", () => {
    // 399.99 m² rounds to 100.0 sq wah, which is exactly one ngan.
    expect(toThaiArea(399.99)).toEqual({ rai: 0, ngan: 1, wah: 0 });
    expect(toThaiArea(1599.99)).toEqual({ rai: 1, ngan: 0, wah: 0 });
  });

  it("is safe on bad input", () => {
    expect(toThaiArea(0)).toEqual({ rai: 0, ngan: 0, wah: 0 });
    expect(toThaiArea(-5)).toEqual({ rai: 0, ngan: 0, wah: 0 });
    expect(toThaiArea(Number.NaN)).toEqual({ rai: 0, ngan: 0, wah: 0 });
  });
});

describe("number formatting", () => {
  it("groups thousands and fixes decimals", () => {
    expect(formatNumber(7177.3)).toBe("7,177");
    expect(formatNumber(7177.36, 1)).toBe("7,177.4");
    expect(formatArea(1165.7)).toBe("1,166 m²");
    expect(formatArea(42.25)).toBe("42.3 m²");
    expect(formatMetres(22.99)).toBe("23.0 m");
    expect(formatPercent(41.8)).toBe("42%");
  });

  it("trims trailing zeros in compact form", () => {
    expect(formatCompact(3)).toBe("3");
    expect(formatCompact(2.918)).toBe("2.92");
    expect(formatCompact(3.5, 1)).toBe("3.5");
  });

  it("shows a dash for missing values", () => {
    expect(formatNumber(null)).toBe("—");
    expect(formatArea(undefined)).toBe("—");
    expect(formatMetres(Number.NaN)).toBe("—");
  });
});

describe("height limits", () => {
  it("says 'under' when rounding would reach a threshold the height stays below", () => {
    // the mid-rise class is capped at 22.99 m; "23.0 m" would name the high-rise threshold
    expect(formatHeightLimit(22.99)).toBe("under 23.0 m");
    expect(formatHeightLimit(8.96)).toBe("under 9.0 m");
  });

  it("prints ordinary heights as they round", () => {
    expect(formatHeightLimit(9)).toBe("9.0 m");
    expect(formatHeightLimit(14.37)).toBe("14.4 m");
    expect(formatHeightLimit(23)).toBe("23.0 m");
    expect(formatHeightLimit(22.4)).toBe("22.4 m");
  });

  it("handles missing values", () => {
    expect(formatHeightLimit(null)).toBe("—");
  });

  it("reads naturally after 'up to'", () => {
    expect(formatUpTo(9)).toBe("up to 9.0 m");
    expect(formatUpTo(22.99)).toBe("under 23.0 m");
  });
});

describe("shareOfMaximum", () => {
  it("is plain when every floor counts", () => {
    expect(shareOfMaximum(86, false)).toBe("86% of maximum");
  });

  it("explains itself when parking floors are left out of the count", () => {
    expect(shareOfMaximum(86, true)).toBe("86% of maximum, parking floors not counted");
  });
});
