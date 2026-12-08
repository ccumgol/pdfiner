// Marks: things added on top of a page (text boxes, images, whiteout,
// shapes, highlights, notes, pen strokes, signatures). They are stored per
// page in the page's unrotated space (points, top-left origin, the same
// space as crops), so rotation, crop and undo need nothing special. On save
// each mark becomes a standard PDF annotation (see engine/marks-ops.ts).
import type { CropRect, Size } from "./crop";
import type { PageRef, Rotation } from "./pages";

export type Point = { readonly x: number; readonly y: number };
/** Colour as red, green, blue in 0..1 (the PDF form). */
export type Rgb = readonly [number, number, number];

type Common = { readonly id: string };

export type TextMark = Common & {
  readonly kind: "text";
  readonly rect: CropRect;
  readonly text: string;
  /** Font size in points. */
  readonly size: number;
  readonly color: Rgb;
  /** Page rotation it was written for: it reads upright when the page is turned so. */
  readonly turn?: Rotation;
};
/** A picture (or an image signature); its bytes live in the asset store. */
export type ImageMark = Common & {
  readonly kind: "image";
  readonly rect: CropRect;
  readonly asset: string;
  /** Page rotation it was placed for: it stands upright when the page is turned so. */
  readonly turn?: Rotation;
};
export type WhiteoutMark = Common & { readonly kind: "whiteout"; readonly rect: CropRect };
export type BoxMark = Common & {
  readonly kind: "rect" | "ellipse";
  readonly rect: CropRect;
  readonly color: Rgb;
  readonly width: number;
  readonly fill: Rgb | null;
};
export type LineMark = Common & {
  readonly kind: "line" | "arrow";
  readonly from: Point;
  readonly to: Point;
  readonly color: Rgb;
  readonly width: number;
};
export type HighlightMark = Common & { readonly kind: "highlight"; readonly rect: CropRect; readonly color: Rgb };
export type NoteMark = Common & { readonly kind: "note"; readonly at: Point; readonly text: string };
/** Pen strokes (also drawn signatures). */
export type InkMark = Common & {
  readonly kind: "ink";
  readonly strokes: readonly (readonly Point[])[];
  readonly color: Rgb;
  readonly width: number;
};

/**
 * Eraser strokes: white paint that becomes part of the page when saved
 * (on a plain scan the picture itself is changed), not an annotation.
 */
export type EraseMark = Common & {
  readonly kind: "erase";
  readonly strokes: readonly (readonly Point[])[];
  /** Brush width in points. */
  readonly width: number;
};

/** A yellow "Sign Here" flag (see sign-here.ts). */
export type SignHereMark = Common & {
  readonly kind: "signhere";
  readonly rect: CropRect;
  /** Page rotation it was placed for: it reads upright when the page is turned so. */
  readonly turn?: Rotation;
};

export type Mark =
  | TextMark
  | ImageMark
  | WhiteoutMark
  | BoxMark
  | LineMark
  | HighlightMark
  | NoteMark
  | InkMark
  | EraseMark
  | SignHereMark;
export type MarkKind = Mark["kind"];

/** Size of a sticky note's icon on the page, in points. */
export const NOTE_SIZE = 20;
/** Marks smaller than this (points) after a drag are treated as a click. */
export const MIN_MARK_PT = 4;

let idCounter = 0;
export const newMarkId = (): string => `m${Date.now().toString(36)}${++idCounter}`;

const normRect = (a: Point, b: Point): CropRect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});
export { normRect as rectFromPoints };

/** The smallest rect holding all `points`. */
export function boundsOf(points: readonly Point[]): CropRect {
  if (points.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** The area a mark covers on the page (for selection and hit tests). */
export function markBounds(m: Mark): CropRect {
  switch (m.kind) {
    case "line":
    case "arrow":
      return boundsOf([m.from, m.to]);
    case "note":
      return { x: m.at.x, y: m.at.y, width: NOTE_SIZE, height: NOTE_SIZE };
    case "ink":
      return boundsOf(m.strokes.flat());
    case "erase": {
      const b = boundsOf(m.strokes.flat());
      const r = m.width / 2;
      return { x: b.x - r, y: b.y - r, width: b.width + m.width, height: b.height + m.width };
    }
    default:
      return m.rect;
  }
}

const shiftPoint = (p: Point, dx: number, dy: number): Point => ({ x: p.x + dx, y: p.y + dy });
const shiftRect = (r: CropRect, dx: number, dy: number): CropRect => ({ ...r, x: r.x + dx, y: r.y + dy });

/** The mark moved by (dx, dy) points. */
export function moveMark(m: Mark, dx: number, dy: number): Mark {
  switch (m.kind) {
    case "line":
    case "arrow":
      return { ...m, from: shiftPoint(m.from, dx, dy), to: shiftPoint(m.to, dx, dy) };
    case "note":
      return { ...m, at: shiftPoint(m.at, dx, dy) };
    case "ink":
    case "erase":
      return { ...m, strokes: m.strokes.map((s) => s.map((p) => shiftPoint(p, dx, dy))) };
    default:
      return { ...m, rect: shiftRect(m.rect, dx, dy) };
  }
}

/** Maps a point from rect `a` onto rect `b`, keeping its relative place. */
const remap = (p: Point, a: CropRect, b: CropRect): Point => ({
  x: b.x + (a.width > 0 ? ((p.x - a.x) / a.width) * b.width : 0),
  y: b.y + (a.height > 0 ? ((p.y - a.y) / a.height) * b.height : 0),
});

/** The mark stretched so its bounds become `to`. Notes only move. */
export function resizeMark(m: Mark, to: CropRect): Mark {
  const from = markBounds(m);
  switch (m.kind) {
    case "line":
    case "arrow":
      return { ...m, from: remap(m.from, from, to), to: remap(m.to, from, to) };
    case "note":
      return { ...m, at: { x: to.x, y: to.y } };
    case "ink":
      return { ...m, strokes: m.strokes.map((s) => s.map((p) => remap(p, from, to))) };
    case "erase": {
      // Stretch the strokes' own box (bounds include half the brush).
      const own = boundsOf(m.strokes.flat());
      const r = m.width / 2;
      const inner = { x: to.x + r, y: to.y + r, width: Math.max(0, to.width - m.width), height: Math.max(0, to.height - m.width) };
      return { ...m, strokes: m.strokes.map((s) => s.map((p) => remap(p, own, inner))) };
    }
    default:
      return { ...m, rect: to };
  }
}

/** The page with `change` applied to its marks (a new page; others untouched). */
export function editMarks(
  pages: readonly PageRef[],
  key: string,
  change: (marks: readonly Mark[]) => readonly Mark[],
): PageRef[] {
  return pages.map((p) => {
    if (p.key !== key) return p;
    const marks = change(p.marks ?? []);
    return { ...p, marks: marks.length > 0 ? marks : undefined };
  });
}

export const addMark = (m: Mark) => (marks: readonly Mark[]) => [...marks, m];
export const replaceMark = (m: Mark) => (marks: readonly Mark[]) => marks.map((x) => (x.id === m.id ? m : x));
export const removeMark = (id: string) => (marks: readonly Mark[]) => marks.filter((x) => x.id !== id);

/** True when any of the pages has a whiteout (saving should warn). */
export const hasWhiteout = (pages: readonly PageRef[]) =>
  pages.some((p) => p.marks?.some((m) => m.kind === "whiteout"));

/** Asset ids the pages' marks refer to. */
export function usedAssets(pages: readonly PageRef[]): Set<string> {
  const ids = new Set<string>();
  pages.forEach((p) => p.marks?.forEach((m) => m.kind === "image" && ids.add(m.asset)));
  return ids;
}

/**
 * A point in display space (after the page's extra rotation, relative to
 * the shown `area`'s top-left, points) back to unrotated page space.
 */
export function displayToPage(pt: Point, rotation: Rotation, area: CropRect): Point {
  const { width: w, height: h } = area;
  const local = ((): Point => {
    switch (rotation) {
      case 90:
        return { x: pt.y, y: h - pt.x };
      case 180:
        return { x: w - pt.x, y: h - pt.y };
      case 270:
        return { x: w - pt.y, y: pt.x };
      default:
        return pt;
    }
  })();
  return { x: area.x + local.x, y: area.y + local.y };
}

/** True for a quarter or three-quarter turn (width and height swap). */
export const isSideways = (r: Rotation | undefined) => r === 90 || r === 270;

/** The page point shown at the top-left corner of `rect` on a page turned `turn`. */
export function shownTopLeft(rect: CropRect, turn: Rotation): Point {
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  if (turn === 90) return { x: rect.x, y: bottom };
  if (turn === 180) return { x: right, y: bottom };
  if (turn === 270) return { x: right, y: rect.y };
  return { x: rect.x, y: rect.y };
}

/** `rect` made `height` tall as shown, keeping its shown top edge and width. */
export function withShownHeight(rect: CropRect, turn: Rotation, height: number): CropRect {
  const width = isSideways(turn) ? rect.height : rect.width;
  return rectForDisplayBox(shownTopLeft(rect, turn), { width, height }, turn);
}

/**
 * The page-space rect of a box shown `size` large (display space) whose
 * top-left corner on screen is at page point `at`, on a page turned `turn`.
 */
export function rectForDisplayBox(at: Point, size: Size, turn: Rotation): CropRect {
  const w = isSideways(turn) ? size.height : size.width;
  const h = isSideways(turn) ? size.width : size.height;
  switch (turn) {
    case 90:
      return { x: at.x, y: at.y - h, width: w, height: h };
    case 180:
      return { x: at.x - w, y: at.y - h, width: w, height: h };
    case 270:
      return { x: at.x - w, y: at.y, width: w, height: h };
    default:
      return { x: at.x, y: at.y, width: w, height: h };
  }
}

/** A rect of `size` centred in `area`, scaled down to fit `fraction` of it. */
export function fitCentered(size: Size, area: CropRect, fraction: number, grow = false): CropRect {
  const fit = Math.min((area.width * fraction) / size.width, (area.height * fraction) / size.height);
  const scale = grow ? fit : Math.min(1, fit);
  const width = size.width * scale;
  const height = size.height * scale;
  return { x: area.x + (area.width - width) / 2, y: area.y + (area.height - height) / 2, width, height };
}

/** "#rrggbb" for a colour. */
export function rgbToHex(c: Rgb): string {
  return `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
}

/** Colour from "#rrggbb"; black when the text is not a colour. */
export function hexToRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
}
