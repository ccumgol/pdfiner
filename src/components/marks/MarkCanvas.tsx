// The editing layer of the annotate screen, in page space (points). It
// shows the page's marks, the one being drawn or moved, the selection with
// its resize corner, and the box where text is typed. Mouse input arrives
// through `toPage`, which undoes the page's rotation, crop and zoom.
import { useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  draftMark,
  hitTest,
  isUsable,
  keepsAspect,
  newNoteMark,
  newTextMark,
  resizeFromCorner,
  type DrawTool,
} from "../../model/mark-draft";
import { markBounds, moveMark, newMarkId, resizeMark, type Mark, type Point } from "../../model/marks";
import { newSignHereMark } from "../../model/sign-here";
import type { AnnotateState } from "../../state/useAnnotate";
import { MarkShape } from "./MarkView";
import { TextEditor } from "./TextEditor";

const HANDLE_PX = 10;
const DRAW_TOOLS: readonly string[] = ["whiteout", "rect", "ellipse", "line", "arrow", "highlight", "ink", "erase"];

type Drag =
  | { kind: "draw"; tool: DrawTool; from: Point; path: Point[] }
  | { kind: "move"; from: Point; mark: Mark }
  | { kind: "resize"; mark: Mark };

type Props = {
  st: AnnotateState;
  size: { width: number; height: number };
  /** CSS pixels per point, to keep handles a constant size on screen. */
  scale: number;
  toPage: (clientX: number, clientY: number) => Point;
};

/** Where a press starts: on the selection's corner, on a mark, or on paper. */
function startDrag(st: AnnotateState, p: Point, handle: number): Drag | null {
  if (DRAW_TOOLS.includes(st.tool)) return { kind: "draw", tool: st.tool as DrawTool, from: p, path: [p] };
  if (st.tool !== "select") return null;
  if (st.selected) {
    const b = markBounds(st.selected);
    if (Math.abs(p.x - (b.x + b.width)) <= handle && Math.abs(p.y - (b.y + b.height)) <= handle) {
      return { kind: "resize", mark: st.selected };
    }
  }
  const hit = hitTest(st.marks, p);
  st.select(hit?.id ?? null);
  return hit ? { kind: "move", from: p, mark: hit } : null;
}

function dragResult(drag: Drag, p: Point, st: AnnotateState, id: string): Mark {
  switch (drag.kind) {
    case "draw":
      return draftMark(drag.tool, id, drag.from, p, st.style, drag.path);
    case "move":
      return moveMark(drag.mark, p.x - drag.from.x, p.y - drag.from.y);
    case "resize":
      return resizeMark(drag.mark, resizeFromCorner(markBounds(drag.mark), p, keepsAspect(drag.mark)));
  }
}

export function MarkCanvas({ st, size, scale, toPage }: Props) {
  const drag = useRef<Drag | null>(null);
  const draftId = useRef(newMarkId());
  const [draft, setDraft] = useState<Mark | null>(null);
  const handle = HANDLE_PX / Math.max(scale, 0.01);
  const point = (e: ReactMouseEvent) => toPage(e.clientX, e.clientY);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // Filling a form: the inputs take the presses, the page does nothing.
    if (st.tool === "form") return;
    // While typing, a press elsewhere only ends the typing (through blur).
    if (st.editing) return;
    const p = point(e);
    // Keep the browser from moving focus on this press, which would blur
    // the text box that is about to open.
    if (st.tool === "text" || st.tool === "note") e.preventDefault();
    if (st.tool === "text") return st.startEditing(newTextMark(newMarkId(), p, st.style, st.page.crop ?? { x: 0, y: 0, ...size }, st.page.rotation), true);
    if (st.tool === "note") return st.startEditing(newNoteMark(newMarkId(), p), true);
    if (st.tool === "signhere") return st.add(newSignHereMark(newMarkId(), p, st.page.crop ?? { x: 0, y: 0, ...size }, st.page.rotation));
    drag.current = startDrag(st, p, handle);
    if (drag.current) e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    if (d.kind === "draw" && (d.tool === "ink" || d.tool === "erase")) d.path.push(p);
    setDraft(dragResult(d, p, st, draftId.current));
  };

  /** A cancelled press (lost capture, touch taken by the system) adds nothing. */
  const onCancel = () => {
    drag.current = null;
    setDraft(null);
  };

  const onUp = (e: ReactPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setDraft(null);
    if (!d) return;
    const result = dragResult(d, point(e), st, draftId.current);
    if (d.kind !== "draw") {
      if (result !== d.mark && JSON.stringify(result) !== JSON.stringify(d.mark)) st.replace(result);
      return;
    }
    if (!isUsable(result)) return;
    st.add(result);
    draftId.current = newMarkId();
  };

  const onDoubleClick = (e: ReactMouseEvent) => {
    if (st.tool !== "select") return;
    const hit = hitTest(st.marks, point(e));
    if (hit && (hit.kind === "text" || hit.kind === "note")) st.startEditing(hit, false);
  };

  const shown = st.marks.map((m) => (draft && m.id === draft.id ? draft : m));
  const isNewDraft = draft && !st.marks.some((m) => m.id === draft.id);
  const selected = st.selected && (draft?.id === st.selected.id ? draft : st.selected);
  const box = selected && markBounds(selected);

  return (
    <>
      {shown.map((m) => (
        <MarkShape key={m.id} mark={m} size={size} hidden={st.editing?.mark.id === m.id} />
      ))}
      {isNewDraft && <MarkShape mark={draft} size={size} />}
      <div
        className={`mark-surface tool-${st.tool}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onLostPointerCapture={onCancel}
        onDoubleClick={onDoubleClick}
      />
      {box && !st.editing && (
        <div className="mark-selection" style={{ left: box.x, top: box.y, width: box.width, height: box.height, borderWidth: 1.5 / scale }}>
          <span className="mark-handle" style={{ width: handle, height: handle, right: -handle / 2, bottom: -handle / 2 }} />
        </div>
      )}
      {st.editing && <TextEditor key={st.editing.mark.id} editing={st.editing} onDone={st.finishEditing} />}
    </>
  );
}
