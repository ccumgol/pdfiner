// The text a page already carries (not recognized text), line by line, in
// page space (points, top-left origin), for the AI assistant connection
// and for finding text.
import type * as mupdf from "mupdf";
import type { CropRect } from "../model/crop";
import type { OcrLine } from "../model/ocr";

type StextLine = { bbox: { x: number; y: number; w: number; h: number }; text: string };
type StextBlock = { type: string; lines?: StextLine[] };

const round = (v: number) => Math.round(v * 10) / 10;

/** Lines of text on page `index`, in reading order as mupdf finds them. */
export function pageTextLines(doc: mupdf.PDFDocument, index: number): OcrLine[] {
  const stext = doc.loadPage(index).toStructuredText("preserve-whitespace");
  try {
    const { blocks } = JSON.parse(stext.asJSON()) as { blocks: StextBlock[] };
    return blocks
      .filter((b) => b.type === "text")
      .flatMap((b) => b.lines ?? [])
      .map((l) => ({ text: l.text.trim(), x: round(l.bbox.x), y: round(l.bbox.y), w: round(l.bbox.w), h: round(l.bbox.h) }))
      .filter((l) => l.text !== "");
  } finally {
    stext.destroy();
  }
}

/** mupdf search option; it gives at most 500 places per page. */
const ANY_CASE = "ignore-case";

/** The box around a quad (corner points x, y one after the other). */
function boxOf(quad: mupdf.Quad): CropRect {
  const xs = quad.filter((_, i) => i % 2 === 0);
  const ys = quad.filter((_, i) => i % 2 === 1);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x: round(x), y: round(y), width: round(Math.max(...xs) - x), height: round(Math.max(...ys) - y) };
}

/** Where `query` stands on page `index` (any case; one area per line it runs over), and whether the page has text at all. */
export function searchPage(doc: mupdf.PDFDocument, index: number, query: string): { hits: CropRect[][]; hasText: boolean } {
  const stext = doc.loadPage(index).toStructuredText("");
  try {
    return { hits: stext.search(query, ANY_CASE).map((quads) => quads.map(boxOf)), hasText: stext.asText().trim() !== "" };
  } finally {
    stext.destroy();
  }
}
