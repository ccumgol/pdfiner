// Rewriting the page's own text line by line (M7). The engine finds the
// lines; this turns a line into an edit mark and says which substitute
// fonts a save needs.
import type { CropRect } from "./crop";
import type { OriginalFont } from "./font-reuse";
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
  /** Name of the page font the line is drawn in (its BaseFont). */
  readonly font?: string;
};

/**
 * The page's lines, whether the page is a scan (its text sits on a picture),
 * and for each page font that can be reused, the characters it can draw.
 */
export type PageLines = {
  readonly lines: readonly TextLine[];
  readonly scan: boolean;
  readonly fonts?: Readonly<Record<string, string>>;
};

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
  return { ...found, lines: [...found.lines, ...recognized], scan: found.scan || recognized.length > 0 };
}

/** A bundled font, or a downloaded Google Fonts family (`web:Nanum Pen Script`, `web:Noto Sans KR:700`: see web-font.ts). */
export type FontFamily = "sans" | "serif" | `web:${string}`;
export const fontAsset = (family: FontFamily) => `font:${family}`;
/** The bundled font of the line's kind: it fills in letters other fonts lack. */
export const baseFontOf = (m: Pick<EditTextMark, "serif">): "sans" | "serif" => (m.serif ? "serif" : "sans");
export const fontOf = (m: Pick<EditTextMark, "serif" | "webFont">): FontFamily => (m.webFont ? `web:${m.webFont}` : baseFontOf(m));
/** The Google Fonts family name of a `web:` family, else null. */
export const webFamily = (family: FontFamily): string | null => (family.startsWith("web:") ? family.slice(4) : null);

const BLACK: Rgb = [0, 0, 0];
/** The size is kept within the line's height, so the new text fits where the old was. */
const MAX_SIZE_PER_HEIGHT = 1;

/** The line's page font, when it can be reused (never on a scan, where the text is not drawn). */
function originalFontOf(line: TextLine, found: PageLines): OriginalFont | undefined {
  const chars = line.font === undefined ? undefined : found.fonts?.[line.font];
  return found.scan || chars === undefined ? undefined : { name: line.font!, chars };
}

export function newEditTextMark(id: string, line: TextLine, found: PageLines, paper: Rgb): EditTextMark {
  const originalFont = originalFontOf(line, found);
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
    cover: found.scan,
    ...(originalFont ? { originalFont } : {}),
  };
}

/**
 * How far below the baseline glyphs reach, as a share of the font size.
 * Some files give a line's box only down to the baseline (Type 3 fonts from
 * a browser's print), so its letters' bottoms and the full stop peek out
 * under a cover of the box alone.
 */
const COVER_DESCENT_EM = 0.25;

/** The area painted over an old line: its box, reaching at least down past its letters' bottoms. */
export function coverArea({ rect: r, baseline, size }: Pick<TextLine, "rect" | "baseline" | "size">): CropRect {
  const bottom = Math.max(r.y + r.height, baseline + size * COVER_DESCENT_EM);
  return { ...r, height: bottom - r.y };
}

/** The line under point (x, y), if any. */
export function lineAt(lines: readonly TextLine[], x: number, y: number): TextLine | undefined {
  return lines.find(({ rect: r }) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
}

/** The line whose middle is closest to page height `y` (for sweeping across the gaps between lines). */
export function nearestLine(lines: readonly TextLine[], y: number): TextLine | undefined {
  const mid = ({ rect: r }: TextLine) => Math.abs(r.y + r.height / 2 - y);
  return lines.reduce<TextLine | undefined>((best, l) => (!best || mid(l) < mid(best) ? l : best), undefined);
}

/** True when two areas overlap by more than half of the smaller one. */
export function sameArea(a: CropRect, b: CropRect): boolean {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return false;
  return w * h > 0.5 * Math.min(a.width * a.height, b.width * b.height);
}

/**
 * Substitute fonts the pages' edits may use. Edits meant to keep the page's
 * own font count too: the save falls back to the substitute if that font
 * turns out unusable.
 */
export function usedFonts(pages: readonly PageRef[]): Set<FontFamily> {
  const out = new Set<FontFamily>();
  pages.forEach((p) =>
    p.marks?.forEach((m) => {
      if (m.kind !== "edittext") return;
      out.add(fontOf(m));
      out.add(baseFontOf(m));
    }),
  );
  return out;
}
