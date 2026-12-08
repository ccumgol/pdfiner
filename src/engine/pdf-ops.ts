// Pure PDF operations on top of mupdf. No DOM or worker code here, so the
// same functions run inside the Web Worker and in Vitest (Node).
import * as mupdf from "mupdf";
import { findContentBounds } from "./content-bounds";

export type PageBox = { x0: number; y0: number; x1: number; y1: number };

export type PageInfo = {
  index: number;
  width: number;
  height: number;
};

/** A rectangle in page space: points, top-left origin, unrotated (like getBounds). */
export type PageRect = { x: number; y: number; width: number; height: number };

export type RenderedPage = {
  width: number;
  height: number;
  png: Uint8Array;
};

const PDF_MAGIC = "%PDF-";
const MAX_RENDER_SCALE = 8;

export type PdfOpsErrorCode =
  | "not-pdf"
  | "page-out-of-range"
  | "bad-scale"
  | "bad-rotation"
  | "bad-crop"
  | "empty-output";

export class PdfOpsError extends Error {
  readonly code: PdfOpsErrorCode;

  constructor(code: PdfOpsErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "PdfOpsError";
  }
}

export function isPdfBytes(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_MAGIC.length) return false;
  // The header may be preceded by a few junk bytes; the spec allows 1024.
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  return head.includes(PDF_MAGIC);
}

export function openPdf(bytes: Uint8Array): mupdf.PDFDocument {
  if (!isPdfBytes(bytes)) {
    throw new PdfOpsError("not-pdf", "File does not look like a PDF");
  }
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const pdf = doc.asPDF();
  if (!pdf) {
    throw new PdfOpsError("not-pdf", "Document is not a PDF");
  }
  return pdf;
}

function assertPage(doc: mupdf.PDFDocument, index: number): void {
  const count = doc.countPages();
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new PdfOpsError("page-out-of-range", `Page ${index} is outside 0..${count - 1}`);
  }
}

export function getPageInfos(doc: mupdf.PDFDocument): PageInfo[] {
  const infos: PageInfo[] = [];
  for (let index = 0; index < doc.countPages(); index++) {
    const [x0, y0, x1, y1] = doc.loadPage(index).getBounds();
    infos.push({ index, width: x1 - x0, height: y1 - y0 });
  }
  return infos;
}

export type Rotation = 0 | 90 | 180 | 270;

const isRotation = (r: number): r is Rotation => r === 0 || r === 90 || r === 180 || r === 270;

export function renderPage(
  doc: mupdf.PDFDocument,
  index: number,
  scale: number,
  rotation: Rotation = 0,
): RenderedPage {
  assertPage(doc, index);
  if (!(scale > 0 && scale <= MAX_RENDER_SCALE)) {
    throw new PdfOpsError("bad-scale", `Scale must be in (0, ${MAX_RENDER_SCALE}]`);
  }
  if (!isRotation(rotation)) {
    throw new PdfOpsError("bad-rotation", `Rotation must be 0, 90, 180 or 270`);
  }
  const matrix = mupdf.Matrix.concat(mupdf.Matrix.scale(scale, scale), mupdf.Matrix.rotate(rotation));
  const pixmap = doc
    .loadPage(index)
    .toPixmap(matrix, mupdf.ColorSpace.DeviceRGB, false, true);
  return {
    width: pixmap.getWidth(),
    height: pixmap.getHeight(),
    png: pixmap.asPNG(),
  };
}

export function savePdf(doc: mupdf.PDFDocument): Uint8Array {
  const buffer = doc.saveToBuffer("garbage,compress");
  try {
    // slice() copies out of WASM memory so the result survives buffer reuse.
    return buffer.asUint8Array().slice();
  } finally {
    buffer.destroy();
  }
}

/** Resolution for content detection: enough for margins, cheap to scan. */
const DETECT_DPI = 50;

/** Bounding box of the printed content (scan borders and dust ignored), or null if blank. */
export function detectContent(doc: mupdf.PDFDocument, index: number): PageRect | null {
  assertPage(doc, index);
  const scale = DETECT_DPI / 72;
  const pixmap = doc.loadPage(index).toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceGray, false, true);
  try {
    const found = findContentBounds({
      pixels: pixmap.getPixels(),
      width: pixmap.getWidth(),
      height: pixmap.getHeight(),
      stride: pixmap.getStride(),
    });
    if (!found) return null;
    return { x: found.x / scale, y: found.y / scale, width: found.width / scale, height: found.height / scale };
  } finally {
    pixmap.destroy();
  }
}

/** Sets CropBox and MediaBox of page `i` in `doc` to `rect` (given in page space). */
function cropPage(doc: mupdf.PDFDocument, i: number, rect: PageRect): void {
  if (!(rect.width > 0 && rect.height > 0)) {
    throw new PdfOpsError("bad-crop", "Crop must have a positive size");
  }
  // Page space -> PDF space through the inverse page transform. Both boxes are
  // written directly: setPageBox would re-derive the transform after each box.
  const toPdf = mupdf.Matrix.invert(doc.loadPage(i).getTransform());
  const box = mupdf.Rect.transform([rect.x, rect.y, rect.x + rect.width, rect.y + rect.height], toPdf);
  const pageObj = doc.findPage(i);
  pageObj.put("MediaBox", box);
  pageObj.put("CropBox", box);
}

export type ComposePage = { doc: mupdf.PDFDocument; srcIndex: number; rotation: Rotation; crop?: PageRect };

/**
 * Builds a new PDF from pages of one or more documents, in the given order,
 * applying each page's crop (CropBox + MediaBox) and adding its extra
 * rotation to /Rotate. Used for save, merge and split.
 */
export function composePdf(pages: readonly ComposePage[]): Uint8Array {
  if (pages.length === 0) throw new PdfOpsError("empty-output", "No pages to write");
  const out = new mupdf.PDFDocument();
  // One graft map per source so shared fonts/images are copied once.
  const maps = new Map<mupdf.PDFDocument, mupdf.PDFGraftMap>();
  try {
    pages.forEach(({ doc, srcIndex, rotation, crop }, i) => {
      assertPage(doc, srcIndex);
      if (!isRotation(rotation)) {
        throw new PdfOpsError("bad-rotation", `Rotation must be 0, 90, 180 or 270`);
      }
      let map = maps.get(doc);
      if (!map) {
        map = out.newGraftMap();
        maps.set(doc, map);
      }
      map.graftPage(-1, doc, srcIndex);
      if (crop) cropPage(out, i, crop); // before rotating: crop is in unrotated space
      if (rotation !== 0) {
        const pageObj = out.findPage(i);
        const current = pageObj.getInheritable("Rotate");
        const base = current.isNumber() ? current.asNumber() : 0;
        pageObj.put("Rotate", (((base + rotation) % 360) + 360) % 360);
      }
    });
    return savePdf(out);
  } finally {
    maps.forEach((m) => m.destroy());
    out.destroy();
  }
}
