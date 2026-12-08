// The "Sign Here" flag: a yellow tag pointing right, telling the reader
// where to sign. Always in English (the files go to customers). The same
// geometry draws it on screen (MarkView) and in the PDF (marks-ops).
import type { CropRect, Size } from "./crop";
import { rectForDisplayBox, type Point, type Rgb, type SignHereMark } from "./marks";
import type { Rotation } from "./pages";

export const SIGN_HERE_TEXT = "Sign Here";
/** Shown size of a new flag, in points. */
export const SIGN_HERE_SIZE: Size = { width: 120, height: 30 };
export const SIGN_HERE_FILL: Rgb = [1, 0.84, 0.1];
export const SIGN_HERE_INK: Rgb = [0.2, 0.2, 0.2];
/** Width of "Sign Here" in Helvetica-Bold, in ems (4.668, rounded up). */
export const TEXT_EM = 4.7;

/** Outline (clockwise from top-left), text start and size of a flag shown `size` large. */
export type SignHereShape = {
  readonly outline: readonly Point[];
  readonly textX: number;
  /** Text baseline, from the top. */
  readonly baseline: number;
  readonly fontSize: number;
};

export function signHereShape({ width, height }: Size): SignHereShape {
  const tip = Math.min(height / 2, width / 3);
  const pad = height / 4;
  const fontSize = Math.max(1, Math.min(height / 2, (width - tip - 2 * pad) / TEXT_EM));
  return {
    outline: [
      { x: 0, y: 0 },
      { x: width - tip, y: 0 },
      { x: width, y: height / 2 },
      { x: width - tip, y: height },
      { x: 0, y: height },
    ],
    textX: pad,
    baseline: height / 2 + fontSize * 0.35,
    fontSize,
  };
}

const clampInto = (r: CropRect, page: CropRect): CropRect => {
  const width = Math.min(r.width, page.width);
  const height = Math.min(r.height, page.height);
  return {
    x: Math.min(Math.max(r.x, page.x), page.x + page.width - width),
    y: Math.min(Math.max(r.y, page.y), page.y + page.height - height),
    width,
    height,
  };
};

/** A new flag whose shown top-left corner is at `at`, upright on a page turned `turn`, kept on `page`. */
export function newSignHereMark(id: string, at: Point, page: CropRect, turn: Rotation = 0): SignHereMark {
  const rect = clampInto(rectForDisplayBox(at, SIGN_HERE_SIZE, turn), page);
  const mark: SignHereMark = { id, kind: "signhere", rect };
  return turn ? { ...mark, turn } : mark;
}
