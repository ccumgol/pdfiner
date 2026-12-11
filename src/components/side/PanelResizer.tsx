// The grip on the sidebar's right edge: drag it (or use the arrow keys when
// it has focus) to make the sidebar wider or narrower. While dragging, the
// width is only shown; it is saved with the view when the drag ends.
import { useRef } from "react";
import { useMessages } from "../../i18n/context";
import { clampPanelWidth, PANEL_MAX_PX, PANEL_MIN_PX } from "../../model/view";

const KEY_STEP_PX = 16;

type Props = {
  width: number;
  /** The width while dragging (not saved yet). */
  onDrag: (px: number) => void;
  /** The width to keep. */
  onDone: (px: number) => void;
};

export function PanelResizer({ width, onDrag, onDone }: Props) {
  const t = useMessages();
  const start = useRef<{ x: number; width: number } | null>(null);
  const at = (clientX: number) => (start.current ? clampPanelWidth(start.current.width + clientX - start.current.x) : width);
  return (
    <div
      className="panel-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={t.panelResize}
      aria-valuemin={PANEL_MIN_PX}
      aria-valuemax={PANEL_MAX_PX}
      aria-valuenow={width}
      tabIndex={0}
      data-tip={t.panelResize}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, width };
      }}
      onPointerMove={(e) => start.current && onDrag(at(e.clientX))}
      onPointerUp={(e) => {
        if (!start.current) return;
        const px = at(e.clientX);
        start.current = null;
        onDone(px);
      }}
      onPointerCancel={() => {
        start.current = null;
        onDone(width);
      }}
      onKeyDown={(e) => {
        const delta = e.key === "ArrowLeft" ? -KEY_STEP_PX : e.key === "ArrowRight" ? KEY_STEP_PX : 0;
        if (!delta) return;
        e.preventDefault();
        onDone(clampPanelWidth(width + delta));
      }}
    />
  );
}
