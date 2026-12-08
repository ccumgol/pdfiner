// Round handles just outside the page corners on the adjust screen. Dragging
// one turns the page about its centre, like turning a sheet on a desk; the
// angle shows while dragging. Pointer capture keeps the drag going when the
// pointer leaves the handle.
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { dragSkew, formatSkew } from "../model/skew";

const CORNERS = ["nw", "ne", "se", "sw"] as const;

type Drag = { center: { x: number; y: number }; start: { x: number; y: number }; startDeg: number };

type Props = {
  deg: number;
  onTurn: (deg: number) => void;
  label: string;
  children: ReactNode;
};

export function RotateHandles({ deg, onTurn, label, children }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      center: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
      start: { x: e.clientX, y: e.clientY },
      startDeg: deg,
    };
    setDragging(true);
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current) onTurn(dragSkew({ ...drag.current, now: { x: e.clientX, y: e.clientY } }));
  };

  const up = () => {
    drag.current = null;
    setDragging(false);
  };

  return (
    <div ref={boxRef} className="rotate-box">
      {children}
      {CORNERS.map((c) => (
        <div
          key={c}
          className={`rotate-handle rotate-handle-${c}`}
          role="slider"
          aria-label={label}
          aria-valuenow={deg}
          title={label}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      ))}
      {dragging && <div className="rotate-badge">{formatSkew(deg)}</div>}
    </div>
  );
}
