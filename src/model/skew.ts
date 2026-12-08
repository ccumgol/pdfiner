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

type Point = { x: number; y: number };

/** Pointer closer than this to the centre gives no reliable angle. */
const MIN_DRAG_RADIUS_PX = 4;

/**
 * Skew while dragging a rotation handle: the angle swept around `center`
 * from `start` to `now` (screen pixels, y down, so clockwise is positive),
 * added to the skew at the start of the drag and snapped to SKEW_STEP_DEG.
 */
export function dragSkew({ center, start, now, startDeg }: { center: Point; start: Point; now: Point; startDeg: number }): number {
  if (Math.hypot(now.x - center.x, now.y - center.y) < MIN_DRAG_RADIUS_PX) return startDeg;
  const angle = (p: Point) => (Math.atan2(p.y - center.y, p.x - center.x) * 180) / Math.PI;
  const swept = ((((angle(now) - angle(start)) % 360) + 540) % 360) - 180; // into -180..180
  return clampSkew(Math.round((startDeg + swept) / SKEW_STEP_DEG) * SKEW_STEP_DEG);
}
