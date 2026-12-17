// Marks: things added on top of a page (text boxes, images, whiteout,
// shapes, highlights, notes, pen strokes, signatures). They are stored per
// page in the page's unrotated space (points, top-left origin, the same
// space as crops), so rotation, crop and undo need nothing special. On save
// each mark becomes a standard PDF annotation (see engine/marks-ops.ts).
import type { TextAlign, TextVAlign } from "./text-box";
import type { OriginalFont } from "./font-reuse";
import type { CropRect, Size } from "./crop";
import type { FieldMark } from "./field-marks";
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
  /** Background colour (none: clear). See text-box.ts. */
  readonly fill?: Rgb;
  /** Inner margin in points (none: 0). */
  readonly padding?: number;
  /** Horizontal place of the text (none: left). */
  readonly align?: TextAlign;
  /** Vertical place of the text (none: top). */
  readonly valign?: TextVAlign;
  /** Text filled into the page (a name or date on a contract): belongs to the page, so it stays when annotations are hidden. */
  readonly filled?: true;
};
/** A picture (or an image signature); its bytes live in the asset store. */
export type ImageMark = Common & {
  readonly kind: "image";
  readonly rect: CropRect;
  readonly asset: string;
  /** Page rotation it was placed for: it stands upright when the page is turned so. */
  readonly turn?: Rotation;
  /** A signature or stamp, not just a picture (see annots-shown.ts). */
  readonly signed?: true;
};
export type WhiteoutMark = Common & { readonly kind: "whiteout"; readonly rect: CropRect };
export type BoxMark = Common & {
  readonly kind: "rect" | "ellipse";
  readonly rect: CropRect;
  readonly color: Rgb;
  readonly width: number;
  readonly fill: Rgb | null;
  /** Corner radius in points (rectangles only); none means square corners. */
  readonly radius?: number;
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
/** How a pen stroke looks (see pen-kinds.ts); none means the plain pen. */
export type PenKind = "pen" | "brush" | "pencil" | "marker";
/** Pen strokes (also drawn signatures). */
export type InkMark = Common & {
  readonly kind: "ink";
  readonly strokes: readonly (readonly Point[])[];
  readonly color: Rgb;
  readonly width: number;
  readonly pen?: PenKind;
  /** A signature (see annots-shown.ts). */
  readonly signed?: true;
};
/** A thick filled arrow that widens from a pointed tail (see shapes.ts). */
export type BigArrowMark = Common & {
  readonly kind: "bigarrow";
  readonly from: Point;
  readonly to: Point;
  readonly color: Rgb;
  readonly width: number;
  /** How far the middle of the arrow bows out of the straight line, in points (sign = side); absent = straight. */
  readonly bend?: number;
};
/** An arrow with one right-angle bend: across first, then up or down. */
export type ElbowMark = Common & { readonly kind: "elbow"; readonly from: Point; readonly to: Point; readonly color: Rgb; readonly width: number };
/** A numbered circle (1, 2, 3...) for marking steps. */
export type BadgeMark = Common & { readonly kind: "badge"; readonly rect: CropRect; readonly number: number; readonly color: Rgb };
/** A text box with a line to the point it is about. */
export type CalloutMark = Common & {
  readonly kind: "callout";
  readonly rect: CropRect;
  readonly anchor: Point;
  readonly text: string;
  readonly size: number;
  readonly color: Rgb;
};
/**
 * The content eraser: an area filled with the paper colour around it.
 * Like the eraser it is painted into the page, and what was under it is removed.
 */
export type PaperMark = Common & { readonly kind: "paper"; readonly rect: CropRect; readonly color: Rgb };
export type MosaicEffect = "pixelate" | "blur";
/** A blurred or pixelated area, baked into the page; what was under it is removed. */
export type MosaicMark = Common & { readonly kind: "mosaic"; readonly rect: CropRect; readonly effect: MosaicEffect; readonly strength: number };
/** Dims the whole page except this area. */
export type SpotlightMark = Common & { readonly kind: "spotlight"; readonly rect: CropRect; readonly round: boolean };
/** A round lens showing what is under it `zoom` times larger. */
export type MagnifierMark = Common & { readonly kind: "magnifier"; readonly rect: CropRect; readonly zoom: number; readonly color: Rgb; readonly width: number };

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

/**
 * A line of the page's own text, rewritten (M7). On save the old line is
 * removed (on a scan, the area is painted `paper` first) and `text` is
 * written in its place: in the page's own font when it has every character,
 * otherwise in an embedded substitute font.
 */
export type EditTextMark = Common & {
  readonly kind: "edittext";
  /** The old line's area, which is cleared. */
  readonly rect: CropRect;
  /** Page y of the old line's baseline; the new text sits on it. */
  readonly baseline: number;
  readonly text: string;
  /** The line as it was, shown for reference and used to skip no-op edits. */
  readonly original: string;
  readonly size: number;
  readonly color: Rgb;
  readonly serif: boolean;
  /** Paper colour around the line, for the preview and for covering a scan. */
  readonly paper: Rgb;
  /** True on a scan page: the area is painted over, not only its text removed. */
  readonly cover: boolean;
  /** The page font the line was drawn in, when it can be reused (M7-3). */
  readonly originalFont?: OriginalFont;
  /** False when the person chose the substitute font over the page's own. */
  readonly keepFont?: boolean;
  /** A new line typed below rewritten ones: it only adds text, and removes or covers nothing under it. */
  readonly addedLine?: boolean;
  /** A Google Fonts family chosen for the line (M7-6); the Nanum font of its kind fills in missing letters. */
  readonly webFont?: string;
};

export type { FieldMark } from "./field-marks";

export type Mark =
  | FieldMark
  | EditTextMark
  | TextMark
  | ImageMark
  | WhiteoutMark
  | BoxMark
  | LineMark
  | HighlightMark
  | NoteMark
  | InkMark
  | EraseMark
  | SignHereMark
  | BigArrowMark
  | ElbowMark
  | BadgeMark
  | CalloutMark
  | PaperMark
  | MosaicMark
  | SpotlightMark
  | MagnifierMark;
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

export { markBounds, moveMark, resizeMark } from "./mark-geometry";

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
