// Where dragged pages would land in the thumbnail grid: beside the
// thumbnail nearest the pointer, before or after it by which half the
// pointer is over. Shown as a blue line while dragging.

export type ThumbRect = {
  readonly key: string;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
};

export type DropSlot = {
  /** The pages go before this page; null means at the end. */
  readonly beforeKey: string | null;
  /** The thumbnail the line is drawn beside, and on which side. */
  readonly anchor: string;
  readonly side: "before" | "after";
};

/** Distance from `v` to the range [lo, hi] (0 inside it). */
const gap = (v: number, lo: number, hi: number) => (v < lo ? lo - v : v > hi ? v - hi : 0);

/** The same boxes with the axes swapped (a column reads like a row). */
const transpose = (r: ThumbRect): ThumbRect => ({ key: r.key, left: r.top, right: r.bottom, top: r.left, bottom: r.right });

/**
 * The drop slot for point (x, y) among thumbnails in page order. In a
 * `vertical` list (sidebar) "before" means above.
 */
export function dropSlot(rects: readonly ThumbRect[], x: number, y: number, vertical = false): DropSlot | null {
  if (vertical) return dropSlot(rects.map(transpose), y, x);
  if (rects.length === 0) return null;
  const rowGap = Math.min(...rects.map((r) => gap(y, r.top, r.bottom)));
  const row = rects.filter((r) => gap(y, r.top, r.bottom) === rowGap);
  const nearest = row.reduce((best, r) => (gap(x, r.left, r.right) < gap(x, best.left, best.right) ? r : best));
  const before = x < (nearest.left + nearest.right) / 2;
  if (before) return { beforeKey: nearest.key, anchor: nearest.key, side: "before" };
  const next = rects[rects.indexOf(nearest) + 1];
  return { beforeKey: next ? next.key : null, anchor: nearest.key, side: "after" };
}

/**
 * The page moved pages go before: `beforeKey`, or the first page after it
 * that is not itself moving (null for the end).
 */
export function firstStill(order: readonly string[], beforeKey: string | null, moving: ReadonlySet<string>): string | null {
  if (beforeKey === null) return null;
  const from = order.indexOf(beforeKey);
  if (from < 0) return null;
  return order.slice(from).find((k) => !moving.has(k)) ?? null;
}
