// The frame around the selected mark and the handles to drag: corners of a
// box, the two ends of a line or arrow, and the middle of a thick arrow.
// It sits inside the drawing surface, which takes the presses and asks
// `handleOf` what was pressed. Handles keep their size on screen.
import type { CSSProperties } from "react";
import { cornersFor, hasEnds, type Corner } from "../../model/mark-draft";
import { isSideways, markBounds, type Mark, type Point } from "../../model/marks";
import type { Rotation } from "../../model/pages";
import { bendPoint } from "../../model/shapes";

export type Handle = Corner | "from" | "to" | "bend" | "move";
const HANDLES: readonly string[] = ["nw", "ne", "se", "sw", "from", "to", "bend", "move"];
/** Half of .mark-handle's size (App.css), to centre it. */
const HALF_PX = 11;
const FRAME_PX = 1.5;
/** Marks shown smaller than this (longest side) would be covered by four handles. */
const SMALL_PX = 48;

/** The handle a press landed on, or null. */
export function handleOf(target: EventTarget): Handle | null {
  const name = target instanceof HTMLElement ? target.dataset.handle : undefined;
  return name !== undefined && HANDLES.includes(name) ? (name as Handle) : null;
}

const cornerAt = (m: Mark, c: Corner): Point => {
  const b = markBounds(m);
  return { x: c.endsWith("w") ? b.x : b.x + b.width, y: c.startsWith("n") ? b.y : b.y + b.height };
};

/** The resize arrow for a corner as it is seen on a turned page. */
const cornerCursor = (c: Corner, turn: Rotation) => ((c === "nw" || c === "se") !== isSideways(turn) ? "nwse-resize" : "nesw-resize");

type Props = {
  mark: Mark;
  /** The select tool is chosen (else the mark was just made with its own tool). */
  selecting: boolean;
  /** Pressing inside the frame moves the mark. */
  movable: boolean;
  turn: Rotation;
  scale: number;
};

export function SelectionBox({ mark, selecting, movable, turn, scale }: Props) {
  const box = markBounds(mark);
  const small = Math.max(box.width, box.height) * scale < SMALL_PX;
  const at = (p: Point, extra: CSSProperties = {}): CSSProperties => ({
    left: p.x - HALF_PX / scale, top: p.y - HALF_PX / scale, transform: `scale(${1 / scale})`, ...extra,
  });
  return (
    <>
      {!hasEnds(mark) && (
        <div
          className={`mark-selection${movable ? " movable" : ""}`}
          data-handle={movable ? "move" : undefined}
          style={{ left: box.x, top: box.y, width: box.width, height: box.height, borderWidth: FRAME_PX / scale }}
        />
      )}
      {cornersFor(mark, selecting, turn, small).map((c) => (
        <span key={c} data-handle={c} className="mark-handle" style={at(cornerAt(mark, c), { cursor: cornerCursor(c, turn) })} />
      ))}
      {hasEnds(mark) && <span data-handle="from" className="mark-handle mark-handle-round" style={at(mark.from)} />}
      {hasEnds(mark) && <span data-handle="to" className="mark-handle mark-handle-round" style={at(mark.to)} />}
      {mark.kind === "bigarrow" && <span data-handle="bend" className="mark-handle mark-handle-round mark-bend-handle" style={at(bendPoint(mark.from, mark.to, mark.bend))} />}
    </>
  );
}
