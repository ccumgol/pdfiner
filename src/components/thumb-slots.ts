// Drop slots from the thumbnails on screen (see model/drop-slot).
import { dropSlot, type DropSlot, type ThumbRect } from "../model/drop-slot";

const THUMB_SELECTOR = "[data-page-key]";

/** Thumbnail boxes on screen, in page order. */
function thumbRects(): ThumbRect[] {
  return [...document.querySelectorAll<HTMLElement>(THUMB_SELECTOR)].map((el) => {
    const r = el.getBoundingClientRect();
    return { key: el.dataset.pageKey ?? "", left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  });
}

/** The drop slot under a point in the window (CSS pixels); the sidebar is a column. */
export const slotAt = (x: number, y: number): DropSlot | null =>
  dropSlot(thumbRects(), x, y, document.querySelector(".grid.vertical") !== null);
