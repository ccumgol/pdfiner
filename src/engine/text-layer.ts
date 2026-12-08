// Invisible text from OCR (M10-7). Each line is drawn with text render mode
// 3 (neither filled nor stroked) in a Korean CID font that is not embedded:
// readers map the codes (UTF-16) back to Unicode for search and copying.
// Every code is one em wide in that font, so a horizontal scale makes the
// line exactly as long as the text it covers on the picture.
import * as mupdf from "mupdf";
import type { OcrLine } from "../model/ocr";
import { appendContent, apply, fmt, pageToPdf } from "./page-content";

const FONT_KEY = "PDFinerOCR";
/** Font size as a share of the line box, and where the baseline sits. */
const SIZE_SHARE = 0.8;
const BASELINE_SHARE = 0.2;

const fonts = new WeakMap<mupdf.PDFDocument, mupdf.PDFObject>();

function ocrFont(doc: mupdf.PDFDocument): mupdf.PDFObject {
  let font = fonts.get(doc);
  if (!font) {
    font = doc.addCJKFont(new mupdf.Font("ko"), "ko", 0, false);
    fonts.set(doc, font);
  }
  return font;
}

/** Puts the OCR font in page `i`'s resources. */
function addFontResource(doc: mupdf.PDFDocument, i: number): void {
  const pageObj = doc.findPage(i);
  let res = pageObj.get("Resources");
  if (!res.isDictionary()) {
    res = doc.newDictionary();
    pageObj.put("Resources", res);
  }
  let fontDict = res.get("Font");
  if (!fontDict.isDictionary()) {
    fontDict = doc.newDictionary();
    res.put("Font", fontDict);
  }
  fontDict.put(FONT_KEY, ocrFont(doc));
}

const utf16Hex = (text: string) =>
  [...text]
    .flatMap((ch) => {
      const cp = ch.codePointAt(0) ?? 0x20;
      return cp > 0xffff ? [0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff)] : [cp];
    })
    .map((u) => u.toString(16).padStart(4, "0"))
    .join("");

/** Text operators for one line (page space mapped to PDF space by `toPdf`). */
function lineContent(line: OcrLine, toPdf: mupdf.Matrix): string | null {
  const bottom = apply(toPdf, line.x, line.y + line.h);
  const end = apply(toPdf, line.x + line.w, line.y + line.h);
  const top = apply(toPdf, line.x, line.y);
  const length = Math.hypot(end[0] - bottom[0], end[1] - bottom[1]);
  const height = Math.hypot(top[0] - bottom[0], top[1] - bottom[1]);
  const count = [...line.text].length;
  if (length <= 0 || height <= 0 || count === 0) return null;
  const u = [(end[0] - bottom[0]) / length, (end[1] - bottom[1]) / length];
  const v = [(top[0] - bottom[0]) / height, (top[1] - bottom[1]) / height];
  const size = height * SIZE_SHARE;
  const origin = [bottom[0] + v[0] * height * BASELINE_SHARE, bottom[1] + v[1] * height * BASELINE_SHARE];
  const scale = (100 * length) / (count * size);
  const tm = [u[0], u[1], v[0], v[1], origin[0], origin[1]].map(fmt).join(" ");
  return `/${FONT_KEY} ${fmt(size)} Tf ${fmt(scale)} Tz ${tm} Tm <${utf16Hex(line.text)}> Tj`;
}

/** Writes OCR lines (page space) as invisible text on page `i`. */
export function writeTextLayer(doc: mupdf.PDFDocument, i: number, lines: readonly OcrLine[]): void {
  const toPdf = pageToPdf(doc, i);
  const ops = lines.map((l) => lineContent(l, toPdf)).filter((op): op is string => op !== null);
  if (ops.length === 0) return;
  addFontResource(doc, i);
  appendContent(doc, i, ["BT 3 Tr", ...ops, "ET"].join("\n"));
}
