// Rewriting the page's own text line by line (M7). The engine finds the
// lines; this turns a line into an edit mark and says which substitute
// fonts a save needs.
import type { CropRect } from "./crop";
import type { EditTextMark, Rgb } from "./marks";
import type { OcrLine } from "./ocr";
import type { PageRef } from "./pages";

/** A line of text the page carries, in page space (points, top-left origin). */
export type TextLine = {
  readonly text: string;
  readonly rect: CropRect;
  readonly baseline: number;
  /** Font size as the page draws it. */
  readonly size: number;
  readonly serif: boolean;
};

/** The page's lines, and whether the page is a scan (its text sits on a picture). */
export type PageLines = { readonly lines: readonly TextLine[]; readonly scan: boolean };

/** Recognized lines sit on the picture: font size and baseline as the text layer writes them. */
const OCR_SIZE_SHARE = 0.8;
const OCR_BASELINE_SHARE = 0.8;

const fromOcr = (l: OcrLine): TextLine => ({
  text: l.text,
  rect: { x: l.x, y: l.y, width: l.w, height: l.h },
  baseline: l.y + l.h * OCR_BASELINE_SHARE,
  size: l.h * OCR_SIZE_SHARE,
  serif: false,
});

/** The file's own lines plus text recognized here and not saved yet (a page with recognized text is a scan). */
export function withRecognized(found: PageLines, ocr: readonly OcrLine[] | undefined): PageLines {
  const recognized = (ocr ?? []).map(fromOcr);
  return { lines: [...found.lines, ...recognized], scan: found.scan || recognized.length > 0 };
}

export type FontFamily = "sans" | "serif";
export const fontAsset = (family: FontFamily) => `font:${family}`;
export const fontOf = (m: Pick<EditTextMark, "serif">): FontFamily => (m.serif ? "serif" : "sans");

const BLACK: Rgb = [0, 0, 0];
/** The size is kept within the line's height, so the new text fits where the old was. */
const MAX_SIZE_PER_HEIGHT = 1;

export function newEditTextMark(id: string, line: TextLine, scan: boolean, paper: Rgb): EditTextMark {
  return {
    id,
    kind: "edittext",
    rect: line.rect,
    baseline: line.baseline,
    text: line.text,
    original: line.text,
    size: Math.max(1, Math.min(line.size, line.rect.height * MAX_SIZE_PER_HEIGHT)),
    color: BLACK,
    serif: line.serif,
    paper,
    cover: scan,
  };
}

/** The line under point (x, y), if any. */
export function lineAt(lines: readonly TextLine[], x: number, y: number): TextLine | undefined {
  return lines.find(({ rect: r }) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
}

/** True when two areas overlap by more than half of the smaller one. */
export function sameArea(a: CropRect, b: CropRect): boolean {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return false;
  return w * h > 0.5 * Math.min(a.width * a.height, b.width * b.height);
}

/** Substitute fonts the pages' edits use. */
export function usedFonts(pages: readonly PageRef[]): Set<FontFamily> {
  const out = new Set<FontFamily>();
  pages.forEach((p) => p.marks?.forEach((m) => m.kind === "edittext" && out.add(fontOf(m))));
  return out;
}
