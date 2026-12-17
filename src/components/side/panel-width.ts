// The sidebar's width, shared by the page view and the full-screen tools:
// only shown while dragging, remembered with the view when the drag ends.
import { useState } from "react";
import type { ViewState } from "../../state/useView";

/** Room around a sidebar thumbnail: padding, the selection ring and the scroll bar. */
export const THUMB_INSET_PX = 48;

export function usePanelWidth(views: ViewState) {
  const [dragging, setDragging] = useState<number | null>(null);
  const width = dragging ?? views.view.panelWidth;
  const resizer = {
    width,
    onDrag: setDragging,
    onDone: (px: number) => {
      setDragging(null);
      views.setView({ panelWidth: px });
    },
  };
  return { width, resizer };
}
