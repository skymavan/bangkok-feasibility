/** Display formatting and Thai land-unit conversion. No regulatory arithmetic lives here. */

export const SQM_PER_RAI = 1600;
export const SQM_PER_NGAN = 400;
export const SQM_PER_SQ_WAH = 4;

export interface ThaiArea {
  rai: number;
  ngan: number;
  /** Square wah, rounded to one decimal. */
  wah: number;
}

/** 1 rai = 4 ngan = 400 sq wah = 1,600 m². */
export function toThaiArea(areaM2: number): ThaiArea {
  if (!Number.isFinite(areaM2) || areaM2 <= 0) return { rai: 0, ngan: 0, wah: 0 };
  // Work in tenths of a square wah so rounding carries cleanly.
  const tenths = Math.round((areaM2 / SQM_PER_SQ_WAH) * 10);
  const rai = Math.floor(tenths / 4000);
  const afterRai = tenths - rai * 4000;
  const ngan = Math.floor(afterRai / 1000);
  const wah = (afterRai - ngan * 1000) / 10;
  return { rai, ngan, wah };
}

export function formatThaiArea(areaM2: number): string {
  const { rai, ngan, wah } = toThaiArea(areaM2);
  const wahText = Number.isInteger(wah) ? String(wah) : wah.toFixed(1);
  return `${rai} rai ${ngan} ngan ${wahText} sq wah`;
}

const EM_DASH = "—";

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EM_DASH;
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** Trims trailing zeros: 3 → "3", 3.5 → "3.5", 3.25 → "3.25". */
export function formatCompact(value: number | null | undefined, maxDigits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EM_DASH;
  return value.toLocaleString("en-US", { maximumFractionDigits: maxDigits });
}

export function formatArea(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EM_DASH;
  return `${formatNumber(value, Math.abs(value) < 100 ? 1 : 0)} m²`;
}

export function formatMetres(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EM_DASH;
  return `${formatNumber(value, digits)} m`;
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EM_DASH;
  return `${formatNumber(value, digits)}%`;
}

export function formatVolume(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EM_DASH;
  return `${formatNumber(value, 0)} m³`;
}

/**
 * A height limit to one decimal. A cap just below a whole-metre threshold
 * (22.99 m, below the 23 m high-rise line) would round up onto the threshold
 * itself, so it reads "under 23.0 m" instead.
 */
export function formatHeightLimit(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EM_DASH;
  const rounded = Math.round(value * 10) / 10;
  const overstated = rounded > value + 1e-9 && Number.isInteger(rounded);
  return `${overstated ? "under " : ""}${formatNumber(rounded, 1)} m`;
}

/** "up to 9.0 m", or "under 23.0 m" where the limit is not reached. */
export function formatUpTo(value: number | null | undefined): string {
  const text = formatHeightLimit(value);
  return text.startsWith("under ") || text === EM_DASH ? text : `up to ${text}`;
}

/** A concept's floor area as a share of the maximum, saying what the share leaves out. */
export function shareOfMaximum(percent: number, parkingExcluded: boolean): string {
  const share = `${formatPercent(percent, 0)} of maximum`;
  return parkingExcluded ? `${share}, parking floors not counted` : share;
}
