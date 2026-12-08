// The crop frame drawn over the page on the crop screen. Drag inside to move
// it; with a free frame, drag a handle to resize. Everything outside the
// frame is dimmed so the result is easy to judge.
import { useRef, type PointerEvent } from "react";
import { MM_TO_PT, type CropRect, type Size } from "../model/crop";
import { dragRect, RESIZE_HANDLES, type Handle } from "../model/crop-drag";

type Props = {
  frame: CropRect;
  /** Display-space page size in points. */
  page: Size;
  /** CSS pixels per point. */
  scale: number;
  /** Paper frames keep their size and can only be moved. */
  fixedSize: boolean;
  onChange: (frame: CropRect) => void;
};

type Drag = { handle: Handle; start: CropRect; x: number; y: number };

const mm = (pt: number) => Math.round(pt / MM_TO_PT);

export function CropFrame({ frame, page, scale, fixedSize, onChange }: Props) {
  const drag = useRef<Drag | null>(null);

  const begin = (handle: Handle) => (e: PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, start: frame, x: e.clientX, y: e.clientY };
  };

  const onMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    onChange(dragRect(d.start, d.handle, (e.clientX - d.x) / scale, (e.clientY - d.y) / scale, page));
  };

  const end = (e: PointerEvent<HTMLElement>) => {
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const handlers = { onPointerMove: onMove, onPointerUp: end, onPointerCancel: end };

  return (
    <div
      className="crop-frame"
      role="group"
      aria-label={`${mm(frame.width)} × ${mm(frame.height)} mm`}
      style={{ left: frame.x * scale, top: frame.y * scale, width: frame.width * scale, height: frame.height * scale }}
      onPointerDown={begin("move")}
      {...handlers}
    >
      <span className="crop-size">
        {mm(frame.width)} × {mm(frame.height)} mm
      </span>
      {!fixedSize &&
        RESIZE_HANDLES.map((h) => (
          <span key={h} className={`crop-handle crop-handle-${h}`} onPointerDown={begin(h)} {...handlers} />
        ))}
    </div>
  );
}
