// Drop slots from the thumbnails on screen (see model/drop-slot).
import { dropSlot, type DropSlot, type ThumbRect } from "../model/drop-slot";

const THUMB_SELECTOR = "[data-page-key]";

const PANE_SELECTOR = ".doc-pane";

/** The document pane under a point (split view has two), or null. */
export const paneAt = (x: number, y: number): HTMLElement | null =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>(PANE_SELECTOR) ?? null;

/** Thumbnail boxes inside `root`, in page order. */
function thumbRects(root: ParentNode): ThumbRect[] {
  return [...root.querySelectorAll<HTMLElement>(THUMB_SELECTOR)].map((el) => {
    const r = el.getBoundingClientRect();
    return { key: el.dataset.pageKey ?? "", left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  });
}

/** The page pictures in `grid`, in page order and in the grid's own space. */
export function pictureRects(grid: HTMLElement): ThumbRect[] {
  const g = grid.getBoundingClientRect();
  return [...grid.querySelectorAll<HTMLElement>(THUMB_SELECTOR)].map((el) => {
    const r = (el.querySelector(".thumb-box") ?? el).getBoundingClientRect();
    return { key: el.dataset.pageKey ?? "", left: r.left - g.left, top: r.top - g.top, right: r.right - g.left, bottom: r.bottom - g.top };
  });
}

/**
 * The drop slot nearest a point (CSS pixels) among the thumbnails of `root`,
 * by default the pane under the point; the sidebar is a column.
 */
export function slotAt(x: number, y: number, root: ParentNode | null = paneAt(x, y)): DropSlot | null {
  const scope = root ?? document;
  return dropSlot(thumbRects(scope), x, y, scope.querySelector(".grid.vertical") !== null);
}
