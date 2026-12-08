// Pure PDF operations on top of mupdf. No DOM or worker code here, so the
// same functions run inside the Web Worker and in Vitest (Node).
import * as mupdf from "mupdf";
import { findContentBounds } from "./content-bounds";
import { renderGray, skewPageContent } from "./deskew-ops";
import { copyWidgets, fillFields, finishForm, type FieldValues } from "./form-ops";
import { writeMarks, type AssetBytes } from "./marks-ops";
import type { Mark } from "../model/marks";
import { PdfOpsError } from "./errors";
import { resaveScanPage } from "./resave";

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

export { PdfOpsError, type PdfOpsErrorCode } from "./errors";

export function isPdfBytes(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_MAGIC.length) return false;
  // The header may be preceded by a few junk bytes; the spec allows 1024.
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  return head.includes(PDF_MAGIC);
}

/** Opens a PDF; a protected one needs its `password` (user or owner). */
export function openPdf(bytes: Uint8Array, password?: string): mupdf.PDFDocument {
  if (!isPdfBytes(bytes)) {
    throw new PdfOpsError("not-pdf", "File does not look like a PDF");
  }
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const pdf = doc.asPDF();
  if (!pdf) {
    doc.destroy();
    throw new PdfOpsError("not-pdf", "Document is not a PDF");
  }
  if (pdf.needsPassword()) {
    const code = password === undefined ? "needs-password" : pdf.authenticatePassword(password) === 0 ? "wrong-password" : null;
    if (code) {
      pdf.destroy();
      throw new PdfOpsError(code, code === "needs-password" ? "The PDF is protected by a password" : "The password is not right");
    }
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

/**
 * mupdf's save options are "key=value" pairs split at commas, so a comma
 * would cut the password short.
 */
export function checkPassword(password: string): void {
  if (password === "" || password.includes(",")) {
    throw new PdfOpsError("bad-password", "A password must not be empty or contain a comma");
  }
}

/** Saves `doc`; with a `password`, the file is AES-256 encrypted and needs it to open. */
export function savePdf(doc: mupdf.PDFDocument, password?: string): Uint8Array {
  let options = "garbage,compress";
  if (password !== undefined) {
    checkPassword(password);
    options += `,encrypt=aes-256,user-password=${password},owner-password=${password}`;
  }
  const buffer = doc.saveToBuffer(options);
  try {
    // slice() copies out of WASM memory so the result survives buffer reuse.
    return buffer.asUint8Array().slice();
  } finally {
    buffer.destroy();
  }
}

/** Resolution for content detection: enough for margins, cheap to scan. */
const DETECT_DPI = 50;

/**
 * Bounding box of the printed content (scan borders and dust ignored) as the
 * page looks after a `skew` correction, or null if blank.
 */
export function detectContent(doc: mupdf.PDFDocument, index: number, skew = 0): PageRect | null {
  assertPage(doc, index);
  const scale = DETECT_DPI / 72;
  const pixmap = renderGray(doc, index, DETECT_DPI, skew);
  try {
    // A rotated render covers more than the page; pixel (0, 0) sits at
    // (getX, getY) in device space, which is page space times `scale`.
    const ox = pixmap.getX();
    const oy = pixmap.getY();
    const found = findContentBounds({
      pixels: pixmap.getPixels(),
      width: pixmap.getWidth(),
      height: pixmap.getHeight(),
      stride: pixmap.getStride(),
    });
    if (!found) return null;
    return {
      x: (ox + found.x) / scale,
      y: (oy + found.y) / scale,
      width: found.width / scale,
      height: found.height / scale,
    };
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

export type ComposePage = {
  doc: mupdf.PDFDocument;
  srcIndex: number;
  rotation: Rotation;
  crop?: PageRect;
  /** Deskew correction in degrees, clockwise. */
  skew?: number;
  /** Added marks, in the unrotated page space. */
  marks?: readonly Mark[];
  /** Form values set by the user, by field name. */
  fields?: FieldValues;
};

/**
 * Builds a new PDF from pages of one or more documents, in the given order,
 * applying each page's deskew and crop (CropBox + MediaBox) and adding its extra
 * rotation to /Rotate. Used for save, merge and split.
 */
export type ComposeOptions = {
  /** Deskewed scan pages get a new straightened image instead of a rotation. */
  resaveImages?: boolean;
  /** Image bytes for picture marks, by asset id. */
  assets?: AssetBytes;
  /** Bake all annotations into the page content (they can no longer be moved). */
  flatten?: boolean;
  /** Encrypt the file with this password (AES-256); none means no password. */
  password?: string;
};

export function composePdf(pages: readonly ComposePage[], options: ComposeOptions = {}): Uint8Array {
  if (pages.length === 0) throw new PdfOpsError("empty-output", "No pages to write");
  const out = new mupdf.PDFDocument();
  // One graft map per source so shared fonts/images are copied once.
  const maps = new Map<mupdf.PDFDocument, mupdf.PDFGraftMap>();
  try {
    pages.forEach(({ doc, srcIndex, rotation, crop, skew, marks }, i) => {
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
      copyWidgets(out, map, doc, srcIndex, i);
      // Order matters: deskew and crop work in the unrotated page space.
      if (skew) skewPageContent(out, i, skew);
      if (skew && options.resaveImages) resaveScanPage(out, i); // same page space afterwards
      // Marks go in before the crop changes the page boxes, so their rects
      // stay in the source page space they were drawn in.
      if (marks) writeMarks(out, i, marks, options.assets ?? {}, options.flatten);
      if (crop) cropPage(out, i, crop);
      if (rotation !== 0) {
        const pageObj = out.findPage(i);
        const current = pageObj.getInheritable("Rotate");
        const base = current.isNumber() ? current.asNumber() : 0;
        pageObj.put("Rotate", (((base + rotation) % 360) + 360) % 360);
      }
    });
    finishForm(out, maps);
    pages.forEach(({ fields }, i) => fields && fillFields(out, i, fields));
    if (options.flatten) out.bake(true, false);
    return savePdf(out, options.password);
  } finally {
    maps.forEach((m) => m.destroy());
    out.destroy();
  }
}
