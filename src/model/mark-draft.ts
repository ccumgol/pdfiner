// Pure helpers for drawing marks with the mouse: the mark a drag makes,
// new text boxes and notes, hit tests and corner resizing. Points are in the
// page's unrotated space.
import { DEFAULT_TEXT_BOX, withTextBoxLook, type TextBoxLook } from "./text-box";
import type { CropRect } from "./crop";
import type { Rotation } from "./pages";
import {
  markBounds,
  MIN_MARK_PT,
  rectForDisplayBox,
  rectFromPoints,
  type BadgeMark,
  type CalloutMark,
  type Mark,
  type MosaicEffect,
  type NoteMark,
  type PenKind,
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
  readonly pen: PenKind;
  readonly mosaic: MosaicEffect;
  /** Mosaic block size or blur radius, in points. */
  readonly strength: number;
  /** Spotlights are round instead of square. */
  readonly round: boolean;
  /** How much the magnifier enlarges. */
  readonly zoom: number;
  /** Rewritten text uses the serif (Myeongjo) font. */
  readonly serif: boolean;
  /** Rewritten text stays in the page's own font when it can (M7-3). */
  readonly keepFont: boolean;
  /** A Google Fonts family for rewritten text; "" goes back to the bundled fonts. Only set on a chosen line. */
  readonly webFont?: string;
  /** Background, margin and text placement of text boxes. */
  readonly textBox: TextBoxLook;
};
export type DrawTool =
  | "whiteout" | "rect" | "roundrect" | "ellipse" | "line" | "arrow" | "bigarrow" | "elbow" | "highlight" | "ink" | "erase"
  | "paper" | "mosaic" | "spotlight" | "magnifier";
export const DRAW_TOOLS: readonly string[] = [
  "whiteout", "rect", "roundrect", "ellipse", "line", "arrow", "bigarrow", "elbow", "highlight", "ink", "erase",
  "paper", "mosaic", "spotlight", "magnifier",
];

export const DEFAULT_STYLE: MarkStyle = {
  color: [0.85, 0.1, 0.1], width: 2, fontSize: 14, fill: false, eraserWidth: 12,
  pen: "pen", mosaic: "pixelate", strength: 8, round: false, zoom: 2, serif: false, keepFont: true,
  textBox: DEFAULT_TEXT_BOX,
};
/** Corner radius of rounded rectangles, in points. */
export const ROUND_RADIUS_PT = 8;
/** Paper colour until the real one is read from the page. */
export const PAPER_WHITE: Rgb = [1, 1, 1];
export const TEXT_COLOR: Rgb = [0, 0, 0];
export const HIGHLIGHT_COLOR: Rgb = [1, 0.9, 0.1];

/** Text, highlights and everything else each remember their own colour. */
export type ColorGroup = "text" | "highlight" | "shape";
export type ToolColors = Readonly<Record<ColorGroup, Rgb>>;
export const DEFAULT_TOOL_COLORS: ToolColors = { text: TEXT_COLOR, highlight: HIGHLIGHT_COLOR, shape: DEFAULT_STYLE.color };

const SHAPE_COLORED = ["rect", "roundrect", "ellipse", "line", "arrow", "bigarrow", "elbow", "ink", "badge", "callout", "magnifier"];

/** The colour group of a tool or mark kind; null when it has no colour. */
export function colorGroup(kind: string): ColorGroup | null {
  if (kind === "text" || kind === "highlight") return kind;
  if (kind === "edittext") return "text";
  return SHAPE_COLORED.includes(kind) ? "shape" : null;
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
    case "roundrect":
      return { id, kind: "rect", rect, color: style.color, width: style.width, fill: style.fill ? style.color : null, radius: ROUND_RADIUS_PT };
    case "line":
    case "arrow":
    case "bigarrow":
    case "elbow":
      return { id, kind: tool, from: a, to: b, color: style.color, width: style.width };
    case "paper":
      return { id, kind: "paper", rect, color: PAPER_WHITE };
    case "mosaic":
      return { id, kind: "mosaic", rect, effect: style.mosaic, strength: style.strength };
    case "spotlight":
      return { id, kind: "spotlight", rect, round: style.round };
    case "magnifier":
      return { id, kind: "magnifier", rect: squareFrom(a, b), zoom: style.zoom, color: style.color, width: style.width };
    case "highlight":
      return { id, kind: "highlight", rect, color: style.color };
    case "ink": {
      const ink = { id, kind: "ink" as const, strokes: [path.length > 0 ? path : [a, b]], color: style.color, width: style.width };
      return style.pen === "pen" ? ink : { ...ink, pen: style.pen };
    }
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
  if (m.kind === "line" || m.kind === "arrow" || m.kind === "bigarrow" || m.kind === "elbow") return Math.hypot(b.width, b.height) >= MIN_MARK_PT;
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
  const plain: TextMark = { id, kind: "text", rect: { x, y, width, height }, text: "", size: style.fontSize, color: style.color };
  const mark = withTextBoxLook(plain, style.textBox);
  return turn ? { ...mark, turn } : mark;
}

/** A circle from `a` (centre) out to `b`, as its bounding square. */
function squareFrom(a: Point, b: Point): CropRect {
  const r = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: a.x - r, y: a.y - r, width: r * 2, height: r * 2 };
}

/** Badge diameter per point of text size. */
const BADGE_PER_FONT = 1.7;

/** The number after the largest badge on the page (1 when there is none). */
export const nextBadgeNumber = (marks: readonly Mark[]) =>
  marks.reduce((n, m) => (m.kind === "badge" ? Math.max(n, m.number + 1) : n), 1);

/** A badge centred on `at`, sized from the text size. */
export function newBadgeMark(id: string, at: Point, style: MarkStyle, number: number): BadgeMark {
  const d = style.fontSize * BADGE_PER_FONT;
  return { id, kind: "badge", rect: { x: at.x - d / 2, y: at.y - d / 2, width: d, height: d }, number, color: style.color };
}

/** Where a callout box goes when the press did not move: up and to the right. */
const CALLOUT_OFFSET = { x: 30, y: -60 };
const CALLOUT_WIDTH_PT = 180;

/**
 * An empty callout pointing at `anchor`, its box starting at `at` (where
 * the drag ended), kept on the page.
 */
export function newCalloutMark(id: string, anchor: Point, at: Point, style: MarkStyle, page: CropRect): CalloutMark {
  const moved = Math.hypot(at.x - anchor.x, at.y - anchor.y) >= MIN_MARK_PT * 3;
  const corner = moved ? at : { x: anchor.x + CALLOUT_OFFSET.x, y: anchor.y + CALLOUT_OFFSET.y };
  const width = Math.min(CALLOUT_WIDTH_PT, page.width);
  const height = Math.min(style.fontSize * TEXT_LINE * TEXT_LINES + 8, page.height);
  const x = Math.min(Math.max(corner.x, page.x), page.x + page.width - width);
  const y = Math.min(Math.max(corner.y, page.y), page.y + page.height - height);
  return { id, kind: "callout", rect: { x, y, width, height }, anchor, text: "", size: style.fontSize, color: style.color };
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

/** Pictures, pen strokes, flags and round things keep their shape when resized. */
export const keepsAspect = (m: Mark) => ["image", "ink", "signhere", "badge", "magnifier"].includes(m.kind);
