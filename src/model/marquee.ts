// Selecting pages by dragging a box over their thumbnails.
import type { ThumbRect } from "./drop-slot";
import type { Selection } from "./selection";

export type Box = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };
type At = { readonly x: number; readonly y: number };

/** The box between two points, whichever way it was dragged. */
export const boxBetween = (a: At, b: At): Box => ({
  left: Math.min(a.x, b.x),
  top: Math.min(a.y, b.y),
  right: Math.max(a.x, b.x),
  bottom: Math.max(a.y, b.y),
});

/**
 * Pages the box touches. In a single column only the height counts: there
 * is little room beside the thumbnails, so dragging down the edge works too.
 */
export const touchedBy = (box: Box, rects: readonly ThumbRect[], oneColumn = false): string[] =>
  rects
    .filter((r) => r.top < box.bottom && r.bottom > box.top && (oneColumn || (r.left < box.right && r.right > box.left)))
    .map((r) => r.key);

/** The selection while a box is dragged: the pages it touches, added to `base` (what was selected and is kept). */
export function boxSelect(base: Selection, touched: readonly string[]): Selection {
  return { keys: new Set([...base.keys, ...touched]), anchor: base.anchor ?? touched[0] ?? null };
}
