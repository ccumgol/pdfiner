// Page pictures for OCR (M10-7), drawn as the page is shown (deskewed).
import * as mupdf from "mupdf";
import { composePdf } from "./pdf-ops";

/** True when the page already has text (nothing to recognize). */
export function pageHasText(doc: mupdf.PDFDocument, index: number): boolean {
  return doc.loadPage(index).toStructuredText("").asText().trim().length > 0;
}

export type OcrPicture = { png: Uint8Array; box: [number, number, number, number] };

/** A gray picture of page `index` as shown (deskewed), at `dpi`, for OCR. */
export function ocrPicture(doc: mupdf.PDFDocument, index: number, dpi: number, skew?: number): OcrPicture {
  const bytes = composePdf([{ doc, srcIndex: index, rotation: 0, ...(skew ? { skew } : {}) }]);
  const shown = mupdf.Document.openDocument(bytes, "application/pdf");
  try {
    const page = shown.loadPage(0);
    const s = dpi / 72;
    const pix = page.toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceGray, false, true);
    try {
      return { png: pix.asPNG(), box: page.getBounds() };
    } finally {
      pix.destroy();
    }
  } finally {
    shown.destroy();
  }
}
