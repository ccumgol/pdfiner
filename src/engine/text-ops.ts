// The text a page already carries (not recognized text), line by line, in
// page space (points, top-left origin), for the AI assistant connection.
import type * as mupdf from "mupdf";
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
