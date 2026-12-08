// Deskew angles per page: degrees, clockwise on screen, the correction to
// apply. Kept in the model so the UI and the engine share the limits.
import type { PageRef } from "./pages";

/** Largest correction accepted; real scans are far below this. */
export const MAX_SKEW_DEG = 15;
export const SKEW_STEP_DEG = 0.1;
export const SKEW_BIG_STEP_DEG = 1;

/** Clamps to ±MAX_SKEW_DEG and rounds to 0.01 degrees (no float drift from steps). */
export function clampSkew(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const clamped = Math.min(Math.max(deg, -MAX_SKEW_DEG), MAX_SKEW_DEG);
  return Math.round(clamped * 100) / 100 || 0;
}

/** Sets the skew of the pages in `angles` (0 removes it); other pages are kept as they are. */
export function setSkews(pages: readonly PageRef[], angles: ReadonlyMap<string, number>): PageRef[] {
  return pages.map((p) => {
    if (!angles.has(p.key)) return p;
    const skew = clampSkew(angles.get(p.key) ?? 0);
    if ((p.skew ?? 0) === skew) return p;
    return { ...p, skew: skew === 0 ? undefined : skew };
  });
}

/** Signed angle for display, e.g. "+0.40°" or "−1.20°". */
export function formatSkew(deg: number): string {
  const sign = deg > 0 ? "+" : deg < 0 ? "−" : "";
  return `${sign}${Math.abs(deg).toFixed(2)}°`;
}
