// The sidebar's width, shared by the page view and the full-screen tools:
// only shown while dragging, remembered with the view when the drag ends.
import { useState, useSyncExternalStore } from "react";
import { PANEL_MIN_PX, THUMB_INSET_PX } from "../../model/view";
import { isNarrowScreen } from "../../platform/os";
import type { ViewState } from "../../state/useView";

/** The most of the window the sidebar takes (App.css and narrow.css: the drawer of a narrow screen is wider). */
const SHARE = 0.6;
const DRAWER_SHARE = 0.8;
const onResize = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};
const widest = () => Math.round(window.innerWidth * (isNarrowScreen() ? DRAWER_SHARE : SHARE));

export function usePanelWidth(views: ViewState) {
  const [dragging, setDragging] = useState<number | null>(null);
  const room = useSyncExternalStore(onResize, widest);
  const width = Math.min(dragging ?? views.view.panelWidth, Math.max(room, PANEL_MIN_PX));
  const resizer = {
    width,
    onDrag: setDragging,
    onDone: (px: number) => {
      setDragging(null);
      views.setView({ panelWidth: px });
    },
  };
  /** Never wider than the sidebar itself. */
  const thumbWidth = Math.min(views.view.thumbPx, width - THUMB_INSET_PX);
  return { width, thumbWidth, resizer };
}
