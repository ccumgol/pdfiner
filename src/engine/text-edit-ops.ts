// Rewriting the page's own text (M7). Finding lines uses mupdf's structured
// text. Saving removes the old line (only its text on a born-digital page;
// on a scan, the picture under it too, then paper colour on top) and writes
// the new text on the old baseline in an embedded substitute font, which is
// cut down to the glyphs used when the file is saved.
import * as mupdf from "mupdf";
import type { EditTextMark, Mark } from "../model/marks";
import { fontAsset, fontOf, type FontFamily, type PageLines, type TextLine } from "../model/text-edit";
import { PdfOpsError } from "./errors";
import { appendContent, apply, fmt, pageToPdf, putFontResource } from "./page-content";

type Bbox = { x: number; y: number; w: number; h: number };
type StextLine = { bbox: Bbox; text: string; y: number; wmode: number; font: { name: string; family: string; size: number } };
type StextBlock = { type: string; bbox: Bbox; lines?: StextLine[] };

/** A page whose pictures cover this share of it is treated as a scan. */
const SCAN_COVER_SHARE = 0.5;
/**
 * Text is removed through a thin band inside the line, between these shares
 * of the font size above the baseline. Every glyph of the line crosses it,
 * but with tight leading the neighbours' glyph boxes overlap the full line
 * box, and a full-box redaction would delete their text too.
 */
const BAND_TOP_EM = 0.5;
const BAND_BOTTOM_EM = 0.2;
/** A horizontal line is at most this many font sizes tall; taller ones run sideways. */
const MAX_HEIGHT_EM = 2;
const SERIF_NAME = /myeong|batang|serif|times|mincho|song|georgia|garamond|roman/i;
const SANS_NAME = /gothic|sans|dotum|gulim|arial|helvet|malgun|nanumsquare|verdana|calibri/i;
const FONT_NAMES: Record<FontFamily, string> = { sans: "NanumGothic", serif: "NanumMyeongjo" };
const RESOURCE: Record<FontFamily, string> = { sans: "PfEditSans", serif: "PfEditSerif" };

const round = (v: number) => Math.round(v * 10) / 10;

function isSerif({ name, family }: StextLine["font"]): boolean {
  if (SERIF_NAME.test(name)) return true;
  if (SANS_NAME.test(name)) return false;
  return family === "serif";
}

function toLine(l: StextLine): TextLine {
  const { x, y, w, h } = l.bbox;
  return {
    text: l.text.trim(),
    rect: { x: round(x), y: round(y), width: round(w), height: round(h) },
    baseline: round(l.y),
    size: round(l.font.size),
    serif: isSerif(l.font),
  };
}

/** The lines of text on page `i`, and whether the page is a scan. */
export function pageLines(doc: mupdf.PDFDocument, i: number): PageLines {
  const page = doc.loadPage(i);
  const [x0, y0, x1, y1] = page.getBounds();
  const stext = page.toStructuredText("preserve-whitespace,preserve-images");
  try {
    const { blocks } = JSON.parse(stext.asJSON()) as { blocks: StextBlock[] };
    const lines = blocks
      .filter((b) => b.type === "text")
      .flatMap((b) => b.lines ?? [])
      .filter((l) => l.text.trim() !== "" && l.bbox.w > 0 && l.bbox.h > 0)
      // Only lines running left to right can be rewritten (no vertical or turned text).
      .filter((l) => l.wmode === 0 && l.bbox.h <= l.font.size * MAX_HEIGHT_EM)
      .map(toLine);
    const pictured = blocks.filter((b) => b.type === "image").reduce((sum, b) => sum + b.bbox.w * b.bbox.h, 0);
    return { lines, scan: pictured >= SCAN_COVER_SHARE * (x1 - x0) * (y1 - y0) };
  } finally {
    stext.destroy();
  }
}

type EmbeddedFont = { font: mupdf.Font; ref: mupdf.PDFObject };
const embedded = new WeakMap<mupdf.PDFDocument, Map<FontFamily, EmbeddedFont>>();

function fontFor(doc: mupdf.PDFDocument, family: FontFamily, assets: Readonly<Record<string, Uint8Array>>): EmbeddedFont {
  const byFamily = embedded.get(doc) ?? new Map<FontFamily, EmbeddedFont>();
  embedded.set(doc, byFamily);
  const known = byFamily.get(family);
  if (known) return known;
  const bytes = assets[fontAsset(family)];
  if (!bytes) throw new PdfOpsError("missing-font", `The ${family} substitute font was not provided`);
  const font = new mupdf.Font(FONT_NAMES[family], bytes);
  const made = { font, ref: doc.addFont(font) };
  copySpaceAsSpace(made);
  byFamily.set(family, made);
  return made;
}

/**
 * The fonts share one glyph between the space and the no-break space, and
 * the made ToUnicode map reads it back as U+00A0, which breaks search and
 * copying of words. Map that glyph back to a plain space.
 */
function copySpaceAsSpace({ font, ref }: EmbeddedFont): void {
  const toUnicode = ref.get("ToUnicode");
  if (!toUnicode.isStream()) return;
  const gid = font.encodeCharacter(0x20).toString(16).padStart(4, "0");
  const map = toUnicode.readStream().asString();
  const fixed = map.replace(new RegExp(`<${gid}>\\s*<00a0>`, "gi"), `<${gid}> <0020>`);
  if (fixed !== map) toUnicode.writeStream(fixed);
}

/**
 * Glyph ids of `text` in `font` (Identity-H codes), as hex. Ligatures and
 * other compatibility forms are spelled out first (NFKC); a character the
 * font still lacks fails the save instead of becoming an empty box.
 */
function glyphHex(font: mupdf.Font, text: string): string {
  const chars = [...text.normalize("NFKC")];
  const gids = chars.map((ch) => font.encodeCharacter(ch.codePointAt(0) ?? 0x20));
  const missing = chars.filter((ch, k) => gids[k] === 0 && ch.trim() !== "");
  if (missing.length > 0) {
    throw new PdfOpsError("missing-glyph", `The substitute font has no glyph for: ${[...new Set(missing)].join(" ")}`);
  }
  return gids.map((g) => g.toString(16).padStart(4, "0")).join("");
}

/** Text operators writing `m.text` on its baseline, upright in page space. */
function textOp(m: EditTextMark, font: mupdf.Font, toPdf: mupdf.Matrix): string {
  const [ox, oy] = apply(toPdf, m.rect.x, m.baseline);
  const [rx, ry] = apply(toPdf, m.rect.x + 1, m.baseline);
  const [ux, uy] = apply(toPdf, m.rect.x, m.baseline - 1);
  const tm = [rx - ox, ry - oy, ux - ox, uy - oy, ox, oy].map(fmt).join(" ");
  const color = m.color.map(fmt).join(" ");
  return `BT /${RESOURCE[fontOf(m)]} ${fmt(m.size)} Tf ${color} rg ${tm} Tm <${glyphHex(font, m.text)}> Tj ET`;
}

/** A rect `r` (page space) as a PDF path in the page's own space. */
function rectPath(r: EditTextMark["rect"], toPdf: mupdf.Matrix): string {
  const corners = [
    [r.x, r.y],
    [r.x + r.width, r.y],
    [r.x + r.width, r.y + r.height],
    [r.x, r.y + r.height],
  ].map(([x, y]) => apply(toPdf, x, y).map(fmt).join(" "));
  return `${corners[0]} m ${corners.slice(1).map((c) => `${c} l`).join(" ")} h`;
}

type Box = readonly [number, number, number, number];
/** The thin band of a line that its own glyphs cross (see BAND_TOP_EM). */
const textBand = (m: EditTextMark): Box => [
  m.rect.x,
  Math.max(m.rect.y, m.baseline - m.size * BAND_TOP_EM),
  m.rect.x + m.rect.width,
  Math.min(m.rect.y + m.rect.height, m.baseline - m.size * BAND_BOTTOM_EM),
];
const wholeBox = ({ rect: r }: EditTextMark): Box => [r.x, r.y, r.x + r.width, r.y + r.height];

/** Applies redactions over `boxes`: text only, or (`pixels`) picture pixels and covered line art only. */
function redact(page: mupdf.PDFPage, boxes: readonly Box[], pixels: boolean): void {
  if (boxes.length === 0) return;
  for (const [x0, y0, x1, y1] of boxes) page.createAnnotation("Redact").setRect([x0, y0, x1, y1]);
  page.applyRedactions(
    false,
    pixels ? mupdf.PDFPage.REDACT_IMAGE_PIXELS : mupdf.PDFPage.REDACT_IMAGE_NONE,
    pixels ? mupdf.PDFPage.REDACT_LINE_ART_REMOVE_IF_COVERED : mupdf.PDFPage.REDACT_LINE_ART_NONE,
    pixels ? mupdf.PDFPage.REDACT_TEXT_NONE : mupdf.PDFPage.REDACT_TEXT_REMOVE,
  );
}

/** Removes the old lines' text, and on a scan the picture under them. */
function removeOld(page: mupdf.PDFPage, edits: readonly EditTextMark[]): void {
  redact(page, edits.map(textBand), false);
  redact(page, edits.filter((m) => m.cover).map(wholeBox), true);
}

export const isEditText = (m: Mark): m is EditTextMark => m.kind === "edittext";

/**
 * Writes page `i`'s rewritten lines into its content. Returns "none" when
 * there are none, "cover" when picture pixels were changed (the scan should
 * be re-saved), otherwise "text".
 */
export function bakeTextEdits(
  doc: mupdf.PDFDocument,
  i: number,
  marks: readonly Mark[],
  assets: Readonly<Record<string, Uint8Array>>,
): "none" | "text" | "cover" {
  const edits = marks.filter(isEditText);
  if (edits.length === 0) return "none";
  const fonts = new Map(edits.map((m) => [fontOf(m), fontFor(doc, fontOf(m), assets)]));
  const page = doc.loadPage(i);
  removeOld(page, edits);
  const toPdf = pageToPdf(doc, i);
  fonts.forEach(({ ref }, family) => putFontResource(doc, i, RESOURCE[family], ref));
  const ops = edits.flatMap((m) => [
    ...(m.cover ? [`q ${m.paper.map(fmt).join(" ")} rg ${rectPath(m.rect, toPdf)} f Q`] : []),
    ...(m.text.trim() === "" ? [] : [textOp(m, fonts.get(fontOf(m))!.font, toPdf)]),
  ]);
  appendContent(doc, i, ops.join("\n"));
  return edits.some((m) => m.cover) ? "cover" : "text";
}
