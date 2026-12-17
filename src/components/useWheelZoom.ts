// Cmd/Ctrl with the mouse wheel zooms the pages inside a scrolling element.
// The spot under the pointer stays where it is: after the new size is laid
// out, the element is scrolled by how far that spot moved.
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { wheelZoomFactor } from "../model/view";

/** A spot on a page, as a share of its box, and where it was on screen. */
type Anchor = { el: Element; fx: number; fy: number; x: number; y: number };

/** How far a point is from a box (0 inside it). */
const distance = (r: DOMRect, x: number, y: number) =>
  Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));

/** The spot under (x, y) on the page closest to it. */
function anchorAt(root: Element, pages: string, x: number, y: number): Anchor | null {
  const boxes = [...root.querySelectorAll(pages)].map((el) => ({ el, r: el.getBoundingClientRect() }));
  if (boxes.length === 0) return null;
  const { el, r } = boxes.reduce((best, b) => (distance(b.r, x, y) < distance(best.r, x, y) ? b : best));
  if (r.width === 0 || r.height === 0) return null;
  return { el, fx: (x - r.left) / r.width, fy: (y - r.top) / r.height, x, y };
}

/** `pages` is the CSS selector of the page boxes inside `rootRef`. */
export function useWheelZoom(rootRef: RefObject<HTMLElement | null>, zoom: number, onZoomBy: (factor: number) => void, pages: string) {
  const anchor = useRef<Anchor | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      // Keeps the webview from zooming the whole window.
      e.preventDefault();
      if (e.deltaY === 0) return;
      anchor.current = anchorAt(root, pages, e.clientX, e.clientY);
      onZoomBy(wheelZoomFactor(e.deltaY, e.deltaMode));
    };
    // React's own wheel handlers are passive and cannot stop the window zoom.
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [rootRef, onZoomBy, pages]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const a = anchor.current;
    anchor.current = null;
    if (!root || !a?.el.isConnected) return;
    const r = a.el.getBoundingClientRect();
    root.scrollBy({ left: r.left + a.fx * r.width - a.x, top: r.top + a.fy * r.height - a.y, behavior: "instant" });
  }, [rootRef, zoom]);
}
