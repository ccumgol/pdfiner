// Selecting thumbnails by dragging a box. A drag that starts on a page
// picture moves the page, so the box starts beside the pictures: in the
// gaps, on the margin or on a page number. With Shift or Cmd/Ctrl held it
// starts anywhere and adds to the selection. Mouse and pen only: a finger
// scrolls the list.
import { useEffect, useRef, useState, type RefObject } from "react";
import { boxBetween, boxSelect, touchedBy, type Box } from "../model/marquee";
import { emptySelection, type Selection } from "../model/selection";
import type { Workspace } from "../state/useWorkspace";
import { pictureRects } from "./thumb-slots";

const SCROLL_ROOT = ".grid-wrap";
/** Presses on these are theirs (All Thumbnails has buttons above the grid). */
const CONTROLS = "button, input, select, a, .doc-title";
const START_PX = 4;
/** Near the list's top or bottom edge it scrolls along, faster nearer the edge. */
const SCROLL_ZONE_PX = 36;
const SCROLL_MAX_PX = 14;

type At = { readonly x: number; readonly y: number };

/** Pixels to scroll this frame for a pointer at `y`. */
function scrollStep(y: number, r: DOMRect): number {
  const over = y < r.top + SCROLL_ZONE_PX ? y - r.top - SCROLL_ZONE_PX : Math.max(0, y - r.bottom + SCROLL_ZONE_PX);
  return Math.max(-SCROLL_MAX_PX, Math.min(over / 3, SCROLL_MAX_PX));
}

function startsBox(e: PointerEvent | MouseEvent, root: HTMLElement): boolean {
  if (e.button !== 0 || !(e.target instanceof Element)) return false;
  if ("pointerType" in e && e.pointerType === "touch") return false;
  if (e.target.closest(CONTROLS)) return false;
  // The scroll bar (a press there is on the scrolling element itself). On a Mac, Ctrl-click opens the menu.
  if (e.clientX - root.getBoundingClientRect().left >= root.clientWidth) return false;
  if (e.shiftKey || e.metaKey || (e.ctrlKey && !/Mac/.test(navigator.userAgent))) return true;
  return !e.ctrlKey && !e.target.closest(".thumb-box");
}

/** The click that ends a drag must not count as one (it would clear or change the selection). */
function skipNextClick(): void {
  const stop = (e: Event) => e.stopPropagation();
  window.addEventListener("click", stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", stop, { capture: true }));
}

/** The box being dragged, in the grid's own space; null when there is none. */
export function useMarquee(grid: RefObject<HTMLElement | null>, ws: Workspace, oneColumn: boolean): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  const latest = useRef({ ws, oneColumn });
  latest.current = { ws, oneColumn };

  useEffect(() => {
    const el = grid.current;
    const root = el?.closest<HTMLElement>(SCROLL_ROOT);
    if (!el || !root) return;
    let drag: { from: At; base: Selection; before: Selection; pointer: At; id: number; on: boolean; frame: number } | null = null;

    /** Window point to grid point (they part when the list scrolls). */
    const inGrid = (p: At): At => {
      const g = el.getBoundingClientRect();
      const r = root.getBoundingClientRect();
      return { x: Math.max(r.left, Math.min(p.x, r.left + root.clientWidth)) - g.left, y: Math.max(r.top, Math.min(p.y, r.bottom)) - g.top };
    };
    const update = () => {
      if (!drag?.on) return;
      const next = boxBetween(drag.from, inGrid(drag.pointer));
      setBox(next);
      latest.current.ws.setSelection(boxSelect(drag.base, touchedBy(next, pictureRects(el), latest.current.oneColumn)));
    };
    const tick = () => {
      if (!drag) return;
      const by = scrollStep(drag.pointer.y, root.getBoundingClientRect());
      if (by !== 0) {
        root.scrollTop += by;
        update();
      }
      drag.frame = requestAnimationFrame(tick);
    };
    const end = () => {
      if (drag) cancelAnimationFrame(drag.frame);
      if (drag?.on) skipNextClick();
      drag = null;
      setBox(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", onKey, true);
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.pointer = { x: e.clientX, y: e.clientY };
      if (!drag.on) {
        const at = inGrid(drag.pointer);
        if (Math.hypot(at.x - drag.from.x, at.y - drag.from.y) < START_PX) return;
        drag.on = true;
        drag.frame = requestAnimationFrame(tick);
      }
      update();
    };
    /** Escape puts the selection back. */
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !drag?.on) return;
      e.stopPropagation();
      latest.current.ws.setSelection(drag.before);
      end();
    };
    const onDown = (e: PointerEvent) => {
      if (drag || !startsBox(e, root)) return;
      e.stopPropagation(); // the thumbnail must not start being dragged
      const before = latest.current.ws.selection;
      const adding = e.shiftKey || e.metaKey || e.ctrlKey;
      const pointer = { x: e.clientX, y: e.clientY };
      drag = { from: inGrid(pointer), base: adding ? before : emptySelection, before, pointer, id: e.pointerId, on: false, frame: 0 };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
      window.addEventListener("keydown", onKey, true);
    };
    // Computers with a touch screen drag thumbnails with mouse events.
    const onMouseDown = (e: MouseEvent) => {
      if (drag) e.stopPropagation();
    };
    root.addEventListener("pointerdown", onDown, true);
    root.addEventListener("mousedown", onMouseDown, true);
    return () => {
      root.removeEventListener("pointerdown", onDown, true);
      root.removeEventListener("mousedown", onMouseDown, true);
      end();
    };
  }, [grid]);

  return box;
}
