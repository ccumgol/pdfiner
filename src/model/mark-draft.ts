// Pure helpers for drawing marks with the mouse: the mark a drag makes,
// new text boxes and notes, hit tests and corner resizing. Points are in the
// page's unrotated space.
import type { CropRect } from "./crop";
import type { Rotation } from "./pages";
import {
  markBounds,
  MIN_MARK_PT,
  rectForDisplayBox,
  rectFromPoints,
  type Mark,
  type NoteMark,
  type Point,
  type Rgb,
  type TextMark,
} from "./marks";

export type MarkStyle = {
  readonly color: Rgb;
  readonly width: number;
  readonly fontSize: number;
  readonly fill: boolean;
  /** Eraser brush width in points. */
  readonly eraserWidth: number;
};
export type DrawTool = "whiteout" | "rect" | "ellipse" | "line" | "arrow" | "highlight" | "ink" | "erase";

export const DEFAULT_STYLE: MarkStyle = { color: [0.85, 0.1, 0.1], width: 2, fontSize: 14, fill: false, eraserWidth: 12 };
export const TEXT_COLOR: Rgb = [0, 0, 0];
export const HIGHLIGHT_COLOR: Rgb = [1, 0.9, 0.1];

/** Text, highlights and everything else each remember their own colour. */
export type ColorGroup = "text" | "highlight" | "shape";
export type ToolColors = Readonly<Record<ColorGroup, Rgb>>;
export const DEFAULT_TOOL_COLORS: ToolColors = { text: TEXT_COLOR, highlight: HIGHLIGHT_COLOR, shape: DEFAULT_STYLE.color };

/** The colour group of a tool or mark kind; null when it has no colour. */
export function colorGroup(kind: string): ColorGroup | null {
  if (kind === "text" || kind === "highlight") return kind;
  return ["rect", "ellipse", "line", "arrow", "ink"].includes(kind) ? "shape" : null;
}
const TEXT_BOX_WIDTH_PT = 220;
const TEXT_LINES = 2;
const TEXT_LINE = 1.3;
/** Extra reach of a hit test around thin marks, in points. */
export const HIT_SLOP_PT = 4;

/** The mark a drag from `a` to `b` draws (ink uses every point of `path`). */
export function draftMark(tool: DrawTool, id: string, a: Point, b: Point, style: MarkStyle, path: readonly Point[] = []): Mark {
  const rect = rectFromPoints(a, b);
  switch (tool) {
    case "whiteout":
      return { id, kind: "whiteout", rect };
    case "rect":
    case "ellipse":
      return { id, kind: tool, rect, color: style.color, width: style.width, fill: style.fill ? style.color : null };
    case "line":
    case "arrow":
      return { id, kind: tool, from: a, to: b, color: style.color, width: style.width };
    case "highlight":
      return { id, kind: "highlight", rect, color: style.color };
    case "ink":
      return { id, kind: "ink", strokes: [path.length > 0 ? path : [a, b]], color: style.color, width: style.width };
    case "erase":
      return { id, kind: "erase", strokes: [path.length > 0 ? path : [a, b]], width: style.eraserWidth };
  }
}

/** True when a drawn mark is big enough to keep (not a stray click). */
export function isUsable(m: Mark): boolean {
  const b = markBounds(m);
  if (m.kind === "ink") return m.strokes.some((s) => s.length > 1);
  // A single press of the eraser wipes a dot.
  if (m.kind === "erase") return m.strokes.some((s) => s.length > 0);
  if (m.kind === "line" || m.kind === "arrow") return Math.hypot(b.width, b.height) >= MIN_MARK_PT;
  return b.width >= MIN_MARK_PT && b.height >= MIN_MARK_PT;
}

/**
 * An empty text box whose top-left corner on screen is at `at`, reading
 * upright on a page turned `turn`, kept on the page.
 */
export function newTextMark(id: string, at: Point, style: MarkStyle, page: CropRect, turn: Rotation = 0): TextMark {
  const box = rectForDisplayBox(at, { width: TEXT_BOX_WIDTH_PT, height: style.fontSize * TEXT_LINE * TEXT_LINES }, turn);
  const width = Math.min(box.width, page.width);
  const height = Math.min(box.height, page.height);
  const x = Math.min(Math.max(box.x, page.x), page.x + page.width - width);
  const y = Math.min(Math.max(box.y, page.y), page.y + page.height - height);
  const mark: TextMark = { id, kind: "text", rect: { x, y, width, height }, text: "", size: style.fontSize, color: style.color };
  return turn ? { ...mark, turn } : mark;
}

export const newNoteMark = (id: string, at: Point): NoteMark => ({ id, kind: "note", at, text: "" });

const contains = (r: CropRect, p: Point, slop: number) =>
  p.x >= r.x - slop && p.x <= r.x + r.width + slop && p.y >= r.y - slop && p.y <= r.y + r.height + slop;

/** The topmost mark under `p`, or null. */
export function hitTest(marks: readonly Mark[], p: Point, slop = HIT_SLOP_PT): Mark | null {
  for (let i = marks.length - 1; i >= 0; i--) {
    if (contains(markBounds(marks[i]), p, slop)) return marks[i];
  }
  return null;
}

/** Bounds with their bottom-right corner dragged to `corner`, never below MIN_MARK_PT. */
export function resizeFromCorner(bounds: CropRect, corner: Point, keepAspect: boolean): CropRect {
  let width = Math.max(MIN_MARK_PT, corner.x - bounds.x);
  let height = Math.max(MIN_MARK_PT, corner.y - bounds.y);
  if (keepAspect && bounds.width > 0 && bounds.height > 0) {
    const ratio = bounds.width / bounds.height;
    if (width / height > ratio) height = width / ratio;
    else width = height * ratio;
  }
  return { x: bounds.x, y: bounds.y, width, height };
}

/** Pictures, pen strokes and Sign Here flags keep their shape when resized. */
export const keepsAspect = (m: Mark) => m.kind === "image" || m.kind === "ink" || m.kind === "signhere";
