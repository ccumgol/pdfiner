// Opens the page menu with the right mouse button (or Ctrl-click on a Mac)
// on a thumbnail or a page. A page that is not selected gets selected first,
// so the menu is always about what is highlighted.
import { useState, type MouseEvent } from "react";
import type { Workspace } from "../state/useWorkspace";
import type { MenuPoint } from "./ui/ContextMenu";

const PAGE_SELECTOR = "[data-page-key], [data-view-key]";

/** A long press on a touch screen also asks for a menu, but there it starts dragging the page. */
const byTouch = (e: MouseEvent) => (e.nativeEvent as Partial<PointerEvent>).pointerType === "touch";

export function usePageMenu(ws: Workspace) {
  const [at, setAt] = useState<MenuPoint | null>(null);
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    if (byTouch(e)) return;
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>(PAGE_SELECTOR) : null;
    const key = el?.dataset.pageKey ?? el?.dataset.viewKey;
    if (key && !ws.selection.keys.has(key)) ws.select([key]);
    setAt({ x: e.clientX, y: e.clientY });
  };
  return { at, onContextMenu, close: () => setAt(null) };
}
