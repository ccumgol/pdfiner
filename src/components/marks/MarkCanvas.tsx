// The editing layer of the annotate screen, in page space (points). It
// shows the page's marks, the one being drawn or moved, the selection with
// its resize handles (also on a mark just made, whose tool stays chosen), and the box where text is typed. Mouse input arrives
// through `toPage`, which undoes the page's rotation, crop and zoom.
import { useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  draftMark,
  hasEnds,
  DRAW_TOOLS,
  hitTest,
  isUsable,
  keepsAspect,
  movesWhenNew,
  newBadgeMark,
  newCalloutMark,
  newNoteMark,
  newTextMark,
  nextBadgeNumber,
  resizeFromCorner,
  straightStroke,
  type Corner,
  type DrawTool,
  type EndedMark,
} from "../../model/mark-draft";
import { useMessages } from "../../i18n/context";
import type { Messages } from "../../i18n/messages";
import { draftField } from "../../model/field-marks";
import { markBounds, moveMark, newMarkId, resizeMark, type BigArrowMark, type Mark, type Point, type Rgb } from "../../model/marks";
import { bendThrough } from "../../model/shapes";
import { draftSignHere, loadSignHereSize, storeSignHereSize } from "../../model/sign-here";
import { blockArea, linesBetween } from "../../model/text-block";
import { lineAt, nearestLine, newEditTextMark, sameArea, type PageLines, type TextLine } from "../../model/text-edit";
import type { AnnotateState } from "../../state/useAnnotate";
import { MarkShape } from "./MarkView";
import { handleOf, SelectionBox, type Handle } from "./SelectionBox";
import { readPaperColor, usePagePicture, type PagePicture } from "./page-picture";
import { BlockEditor } from "./BlockEditor";
import { TextEditor } from "./TextEditor";

/** Tools that follow the pointer. */
const FREEHAND: readonly DrawTool[] = ["ink", "marker", "erase"];
const WHITE: Rgb = [1, 1, 1];

type Drag =
  | { kind: "draw"; tool: DrawTool; from: Point; path: Point[] }
  | { kind: "callout"; from: Point }
  | { kind: "flag"; from: Point }
  | { kind: "field"; from: Point }
  | { kind: "move"; from: Point; mark: Mark }
  | { kind: "resize"; mark: Mark; corner: Corner }
  | { kind: "end"; mark: EndedMark; end: "from" | "to" }
  | { kind: "bend"; mark: BigArrowMark };

type Props = {
  st: AnnotateState;
  size: { width: number; height: number };
  /** CSS pixels per point, to keep handles a constant size on screen. */
  scale: number;
  toPage: (clientX: number, clientY: number) => Point;
  /** The page's text lines, while the Edit text tool is chosen. */
  lines?: PageLines;
};

/** The press on a handle of the selected mark, or on a placed mark just made; null when it is on neither. */
function grabSelected(st: AnnotateState, p: Point, handle: Handle | null): Drag | null {
  const mark = st.selected;
  if (!mark || !handle) return null;
  if (handle === "move") return { kind: "move", from: p, mark };
  if (handle === "bend") return mark.kind === "bigarrow" ? { kind: "bend", mark } : null;
  if (handle === "from" || handle === "to") return hasEnds(mark) ? { kind: "end", mark, end: handle } : null;
  return { kind: "resize", mark, corner: handle };
}

/** Where a press starts: on a mark, or on paper. */
function startDrag(st: AnnotateState, p: Point): Drag | null {
  if (st.tool === "signhere") return { kind: "flag", from: p };
  if (st.tool === "field") return { kind: "field", from: p };
  if (st.tool === "callout") return { kind: "callout", from: p };
  if (DRAW_TOOLS.includes(st.tool)) return { kind: "draw", tool: st.tool as DrawTool, from: p, path: [p] };
  if (st.tool !== "select") return null;
  const hit = hitTest(st.marks, p);
  st.select(hit?.id ?? null);
  return hit ? { kind: "move", from: p, mark: hit } : null;
}

/** The page's visible area (its crop, or the whole page). */
const pageArea = (st: AnnotateState, size: { width: number; height: number }) => st.page.crop ?? { x: 0, y: 0, ...size };

function dragResult(drag: Drag, p: Point, st: AnnotateState, id: string, t: Messages): Mark {
  switch (drag.kind) {
    case "callout":
      return newCalloutMark(id, drag.from, p, st.style, pageArea(st, st.page));
    case "draw":
      return draftMark(drag.tool, id, drag.from, p, st.style, drag.path);
    case "flag":
      return draftSignHere(id, drag.from, p, pageArea(st, st.page), st.page.rotation, loadSignHereSize(localStorage));
    case "field":
      return draftField({
        id, from: drag.from, to: p, type: st.style.field, page: pageArea(st, st.page), turn: st.page.rotation, marks: st.marks, taken: st.fieldNames,
        label: t.fieldLabels[st.style.field], option: t.fieldOption,
      });
    case "end":
      return { ...drag.mark, [drag.end]: p };
    case "move":
      return moveMark(drag.mark, p.x - drag.from.x, p.y - drag.from.y);
    case "resize":
      return resizeMark(drag.mark, resizeFromCorner(markBounds(drag.mark), p, keepsAspect(drag.mark), drag.corner));
    case "bend":
      return { ...drag.mark, bend: bendThrough(drag.mark.from, drag.mark.to, p) };
  }
}

/** Adds a content-eraser area once its paper colour is read (white if it cannot be). */
function addPaper(st: AnnotateState, mark: Mark & { kind: "paper" }, picture: PagePicture | null) {
  if (!picture) return st.add(mark);
  readPaperColor(picture, mark.rect).then(
    (color) => st.add({ ...mark, color }),
    // The picture is not readable (not shown yet): white paper is the safe guess.
    () => st.add(mark),
  );
}

/** Opens the lines from `start` to `end` together, reading the paper colour once. */
function editBlock(st: AnnotateState, found: PageLines, start: TextLine, end: TextLine, picture: PagePicture | null) {
  const picked = linesBetween(found.lines, start, end);
  st.editBlock(picked, found);
  if (!picture) return;
  readPaperColor(picture, picked[0].rect).then(
    (paper) => st.setBlockPaper(paper),
    // Unreadable picture: the lines keep white paper.
    () => undefined,
  );
}

/** Opens `line` for rewriting: its edit if it has one, else a new edit. */
function editLine(st: AnnotateState, found: PageLines, line: TextLine, picture: PagePicture | null) {
  const existing = st.marks.find((m) => m.kind === "edittext" && sameArea(m.rect, line.rect));
  if (existing?.kind === "edittext") return st.startEditing(existing, false);
  const mark = newEditTextMark(newMarkId(), line, found, WHITE);
  // The editor opens at once; the paper colour, read off the picture, follows (white if unreadable).
  st.startEditing(mark, true);
  if (!picture) return;
  readPaperColor(picture, line.rect).then(
    (paper) => st.setLinePaper(mark.id, paper),
    // Unreadable picture: the line keeps white paper.
    () => undefined,
  );
}

/** Dashed frames around the lines that can be rewritten. */
function LineHints({ lines, scale }: { lines: readonly TextLine[]; scale: number }) {
  return (
    <>
      {lines.map(({ rect: r }, k) => (
        <div key={k} className="edit-line-hint" style={{ left: r.x, top: r.y, width: r.width, height: r.height, borderWidth: 1 / scale }} />
      ))}
    </>
  );
}

/** The lines being swept over with the rewrite tool, shown as one frame. */
function LineSweep({ lines, scale }: { lines: readonly TextLine[]; scale: number }) {
  if (lines.length < 2) return null;
  const r = blockArea(lines);
  return <div className="edit-line-sweep" style={{ left: r.x, top: r.y, width: r.width, height: r.height, borderWidth: 2 / scale }} />;
}

export function MarkCanvas({ st, size, scale, toPage, lines }: Props) {
  const t = useMessages();
  const picture = usePagePicture();
  const drag = useRef<Drag | null>(null);
  /** Press on a line with the rewrite tool: dragging to another line takes all lines between. */
  const [sweep, setSweep] = useState<{ start: TextLine; end: TextLine } | null>(null);
  const draftId = useRef(newMarkId());
  const [draft, setDraft] = useState<Mark | null>(null);
  const point = (e: ReactMouseEvent) => toPage(e.clientX, e.clientY);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // Filling a form: the inputs take the presses, the page does nothing.
    if (st.tool === "form") return;
    // While typing, a press elsewhere only ends the typing (through blur).
    if (st.editing || st.block) return;
    const p = point(e);
    // Keep the browser from moving focus on this press, which would blur
    // the text box that is about to open.
    if (st.tool === "text" || st.tool === "note" || st.tool === "callout" || st.tool === "edittext") e.preventDefault();
    const grabbed = grabSelected(st, p, handleOf(e.target));
    if (grabbed) {
      drag.current = grabbed;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (st.tool === "edittext") {
      const line = lines && lineAt(lines.lines, p.x, p.y);
      if (!line) return;
      setSweep({ start: line, end: line });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (st.tool === "text") return st.startEditing(newTextMark(newMarkId(), p, st.style, pageArea(st, size), st.page.rotation), true);
    if (st.tool === "note") return st.startEditing(newNoteMark(newMarkId(), p), true);
    if (st.tool === "badge") return st.add(newBadgeMark(newMarkId(), p, st.style, nextBadgeNumber(st.marks)));
    if (st.tool !== "select") st.select(null);
    drag.current = startDrag(st, p);
    if (drag.current) e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMove = (e: ReactPointerEvent) => {
    if (sweep && lines) {
      const p = point(e);
      const over = lineAt(lines.lines, p.x, p.y) ?? nearestLine(lines.lines, p.y);
      if (over && over !== sweep.end) setSweep({ ...sweep, end: over });
      return;
    }
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    if (d.kind === "draw" && FREEHAND.includes(d.tool)) {
      if (d.tool === "marker" && e.shiftKey) d.path = straightStroke(d.from, p);
      else d.path.push(p);
    }
    setDraft(dragResult(d, p, st, draftId.current, t));
  };

  /** A cancelled press (lost capture, touch taken by the system) adds nothing. */
  const onCancel = () => {
    setSweep(null);
    drag.current = null;
    setDraft(null);
  };

  const onUp = (e: ReactPointerEvent) => {
    if (sweep && lines) {
      setSweep(null);
      if (sweep.start === sweep.end) editLine(st, lines, sweep.start, picture);
      else editBlock(st, lines, sweep.start, sweep.end, picture);
      return;
    }
    const d = drag.current;
    drag.current = null;
    setDraft(null);
    if (!d) return;
    const result = dragResult(d, point(e), st, draftId.current, t);
    if (d.kind === "callout" && result.kind === "callout") {
      st.startEditing(result, true);
      draftId.current = newMarkId();
      return;
    }
    if (result.kind === "signhere" && d.kind !== "move") storeSignHereSize(localStorage, result);
    if (d.kind === "move" || d.kind === "resize" || d.kind === "bend" || d.kind === "end") {
      if (result !== d.mark && JSON.stringify(result) !== JSON.stringify(d.mark)) st.replace(result);
      return;
    }
    if (!isUsable(result)) return;
    if (result.kind === "paper") addPaper(st, result, picture);
    else st.add(result);
    draftId.current = newMarkId();
  };

  const onDoubleClick = (e: ReactMouseEvent) => {
    // With a tool still chosen, only the mark just made opens again.
    const hit = st.tool === "select" ? hitTest(st.marks, point(e)) : handleOf(e.target) === "move" ? st.selected : null;
    if (hit && (hit.kind === "text" || hit.kind === "note" || hit.kind === "callout" || hit.kind === "edittext")) st.startEditing(hit, false);
  };

  const shown = st.marks.map((m) => (draft && m.id === draft.id ? draft : m));
  const isNewDraft = draft && !st.marks.some((m) => m.id === draft.id);
  // While the editor is open the callout's frame stays, under the typing box.
  const editedFrame = st.editing?.mark.kind === "callout" ? st.editing.mark : null;
  const selected = st.selected && (draft?.id === st.selected.id ? draft : st.selected);

  return (
    <>
      {st.tool === "edittext" && lines && <LineHints lines={lines.lines} scale={scale} />}
      {sweep && lines && <LineSweep lines={linesBetween(lines.lines, sweep.start, sweep.end)} scale={scale} />}
      {shown.map((m) => (
        <MarkShape key={m.id} mark={m} size={size} hidden={st.editing?.mark.id === m.id} />
      ))}
      {isNewDraft && <MarkShape mark={draft} size={size} />}
      {editedFrame && <MarkShape mark={{ ...editedFrame, text: "" }} size={size} />}
      <div
        className={`mark-surface tool-${st.tool}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onLostPointerCapture={onCancel}
        onDoubleClick={onDoubleClick}
      >
        {selected && !st.editing && (
          <SelectionBox mark={selected} selecting={st.tool === "select"} movable={st.tool !== "select" && movesWhenNew(selected)} turn={st.page.rotation} scale={scale} />
        )}
      </div>
      {st.editing && <TextEditor key={st.editing.mark.id} editing={st.editing} onDone={st.finishEditing} />}
      {st.block && <BlockEditor block={st.block} onDone={st.finishBlock} />}
    </>
  );
}
