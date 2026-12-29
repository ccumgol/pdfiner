// State of the annotate screen: which page, which tool, the current style,
// the selected mark and the text being typed. Every finished change goes
// to the workspace as one undoable step.
import { applyBlock, blockText } from "../model/text-block";
import type { PageLines, TextLine } from "../model/text-edit";
import { withTextBoxLook } from "../model/text-box";
import { restackMark, type Restack } from "../model/mark-order";
import { useCallback, useMemo, useRef, useState } from "react";
import type { MarkTool } from "../i18n/marks-messages";
import { colorGroup, DEFAULT_STYLE, DEFAULT_TOOL_COLORS, selectsWhenMade, toolOf, withFilled, type MarkStyle, type ToolColors } from "../model/mark-draft";
import { MARKER_WIDEN } from "../model/shapes";
import { drawnNames } from "../model/field-marks";
import { addMark, isSideways, newMarkId, removeMark, replaceMark, withShownHeight, type Mark, type Rgb } from "../model/marks";
import type { Workspace } from "./useWorkspace";

/** A text box or note being typed; `isNew` marks are added only when done. */
export type Editing = { readonly mark: Mark & { kind: "text" | "note" | "callout" | "edittext" }; readonly isNew: boolean };
/** Several page lines open in one box (see text-block.ts). */
export type BlockEditing = { readonly lines: readonly TextLine[]; readonly found: PageLines; readonly text: string; readonly paper: Rgb };

/** A text box made tall enough (as shown) for what was typed into it. */
function grown<M extends Editing["mark"]>(mark: M, shownHeight?: number): M {
  if (!shownHeight || mark.kind === "note" || mark.kind === "edittext") return mark;
  if (mark.kind === "callout") {
    return shownHeight > mark.rect.height ? { ...mark, rect: { ...mark.rect, height: shownHeight } } : mark;
  }
  const turn = mark.turn ?? 0;
  const current = isSideways(turn) ? mark.rect.width : mark.rect.height;
  return shownHeight > current ? { ...mark, rect: withShownHeight(mark.rect, turn, shownHeight) } : mark;
}

/** Applies the style to a mark that has the matching property. */
function restyle(m: Mark, style: Partial<MarkStyle>): Mark {
  switch (m.kind) {
    case "text": {
      const base = withFilled({ ...m, color: style.color ?? m.color, size: style.fontSize ?? m.size }, style.filled ?? m.filled ?? false);
      return style.textBox ? withTextBoxLook(base, style.textBox) : base;
    }
    case "callout":
      return { ...m, color: style.color ?? m.color, size: style.fontSize ?? m.size };
    case "edittext":
      return {
        ...m,
        color: style.color ?? m.color,
        size: style.fontSize ?? m.size,
        serif: style.serif ?? m.serif,
        keepFont: style.keepFont ?? m.keepFont,
        webFont: style.webFont === undefined ? m.webFont : style.webFont || undefined,
      };
    case "badge":
      return { ...m, color: style.color ?? m.color };
    case "mosaic":
      return { ...m, effect: style.mosaic ?? m.effect, strength: style.strength ?? m.strength };
    case "spotlight":
      return { ...m, round: style.round ?? m.round };
    case "magnifier":
      return { ...m, color: style.color ?? m.color, width: style.width ?? m.width, zoom: style.zoom ?? m.zoom };
    case "ink": {
      if (m.pen === "marker") return { ...m, color: style.color ?? m.color, width: style.markerWidth === undefined ? m.width : style.markerWidth / MARKER_WIDEN };
      const pen = style.pen ?? m.pen;
      const base = { ...m, color: style.color ?? m.color, width: style.width ?? m.width };
      return pen && pen !== "pen" ? { ...base, pen } : { ...base, pen: undefined };
    }
    case "rect":
    case "ellipse": {
      const color = style.color ?? m.color;
      const fill = style.fill === undefined ? m.fill && color : style.fill ? color : null;
      return { ...m, color, width: style.width ?? m.width, fill };
    }
    case "line":
    case "arrow":
    case "bigarrow":
    case "elbow":
      return { ...m, color: style.color ?? m.color, width: style.width ?? m.width };
    case "highlight":
      return { ...m, color: style.color ?? m.color };
    case "erase":
      return { ...m, width: style.eraserWidth ?? m.width };
    default:
      return m;
  }
}

/**
 * A rewritten line is kept even when emptied (that removes the line). A new
 * one is added only if its text changed; an old one is kept as typed (with
 * its size, colour and font), and the Delete button restores the line.
 */
function finishLine(mark: Mark & { kind: "edittext" }, before: string, isNew: boolean, change: (fn: (marks: readonly Mark[]) => readonly Mark[]) => void) {
  if (isNew) {
    if (mark.text !== mark.original) change(addMark(mark));
  } else if (mark.text !== before) {
    change(replaceMark(mark));
  }
}

export function useAnnotate(ws: Workspace, startKey: string, firstTool: MarkTool = "select") {
  const [key, setKey] = useState(startKey);
  const [tool, setToolState] = useState<MarkTool>(firstTool);
  const [style, setStyleState] = useState<MarkStyle>(DEFAULT_STYLE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [colors, setColors] = useState<ToolColors>(DEFAULT_TOOL_COLORS);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [block, setBlock] = useState<BlockEditing | null>(null);

  const index = Math.max(0, ws.pages.findIndex((p) => p.key === key));
  const page = ws.pages[index] ?? ws.pages[0];
  const marks = useMemo(() => page?.marks ?? [], [page]);
  const selected = marks.find((m) => m.id === selectedId) ?? null;
  /** Names of every form field, drawn here or in the file. */
  const fieldNames = useMemo(() => new Set([...drawnNames(ws.pages), ...ws.sources.flatMap((s) => s.fields.map((f) => f.name))]), [ws.pages, ws.sources]);
  const latestMarks = useRef(marks);
  latestMarks.current = marks;

  const change = useCallback((fn: (marks: readonly Mark[]) => readonly Mark[]) => {
    if (page) void ws.markPage(page.key, fn);
  }, [page, ws]);

  /** Finishes typing: new empty marks are dropped, empty old ones removed. */
  const finishEditing = useCallback((text?: string, shownHeight?: number) => {
    if (!editing) return;
    const mark = grown({ ...editing.mark, text: text ?? editing.mark.text }, shownHeight);
    if (mark.kind === "edittext") {
      finishLine(mark, editing.mark.text, editing.isNew, change);
      setEditing(null);
      setSelectedId(mark.id);
      return;
    }
    const empty = mark.text.trim() === "";
    if (editing.isNew && !empty) change(addMark(mark));
    else if (!editing.isNew && empty) change(removeMark(mark.id));
    else if (!editing.isNew && mark.text !== editing.mark.text) change(replaceMark(mark));
    setEditing(null);
    setSelectedId(empty ? null : mark.id);
  }, [change, editing]);

  const go = (delta: number) => {
    finishEditing();
    const next = ws.pages[index + delta];
    if (!next) return;
    setKey(next.key);
    setSelectedId(null);
  };

  /** Each tool takes the colour last used with its kind of mark. */
  const setTool = (next: MarkTool) => {
    finishEditing();
    setToolState(next);
    if (next !== "select") setSelectedId(null);
    const group = colorGroup(next);
    if (group) setStyleState((s) => ({ ...s, color: colors[group] }));
  };

  /** Changes the style for new marks and for the selected one. */
  const setStyle = (partial: Partial<MarkStyle>) => {
    setStyleState((s) => ({ ...s, ...partial }));
    const group = colorGroup(tool === "select" && selected ? toolOf(selected) : tool);
    const color = partial.color;
    if (color && group) setColors((c) => ({ ...c, [group]: color }));
    if (selected) change(replaceMark(restyle(selected, partial)));
  };

  return {
    page,
    index,
    marks,
    fieldNames,
    tool,
    setTool,
    style,
    setStyle,
    selected,
    select: setSelectedId,
    editing,
    startEditing: (mark: Editing["mark"], isNew: boolean) => setEditing({ mark, isNew }),
    /**
     * Sets a rewritten line's paper colour, read just after its editor
     * opened: on the open editor, or on the line if typing already ended.
     */
    setLinePaper: (id: string, paper: Rgb) => {
      setEditing((e) => (e?.mark.id === id && e.mark.kind === "edittext" ? { ...e, mark: { ...e.mark, paper } } : e));
      const done = latestMarks.current.find((m) => m.id === id);
      if (done?.kind === "edittext") change(replaceMark({ ...done, paper }));
    },
    finishEditing,
    /** Opens lines for rewriting together. */
    editBlock: (lines: readonly TextLine[], found: PageLines) => {
      finishEditing();
      setSelectedId(null);
      setBlock({ lines, found, text: blockText(lines, latestMarks.current), paper: [1, 1, 1] });
    },
    block,
    /** The paper colour read off the picture after the block opened. */
    setBlockPaper: (paper: Rgb) => setBlock((b) => (b ? { ...b, paper } : b)),
    /** Ends block typing: `text` null leaves the lines as they were. */
    finishBlock: (text: string | null) => {
      if (block && text !== null && text !== block.text) {
        change((marks) => applyBlock(marks, { lines: block.lines, text, found: block.found, paper: block.paper, newId: newMarkId }));
      }
      setBlock(null);
    },
    /** Adds a finished mark. Its tool stays chosen, but the mark can be resized at once. */
    add: (m: Mark) => {
      change(addMark(m));
      setSelectedId(selectsWhenMade(m) ? m.id : null);
    },
    replace: (m: Mark) => change(replaceMark(m)),
    /** Moves the selected mark in the stacking order. */
    restackSelected: (how: Restack) => {
      if (selected) change(restackMark(selected.id, how));
    },
    removeSelected: () => {
      if (!selected) return;
      change(removeMark(selected.id));
      setSelectedId(null);
    },
    go,
  };
}

export type AnnotateState = ReturnType<typeof useAnnotate>;
