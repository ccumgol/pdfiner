// Pure PDF operations on top of mupdf. No DOM or worker code here, so the
// same functions run inside the Web Worker and in Vitest (Node).
import { outlineTree } from "../model/outline";
import { readBookmarks, readPageTags, writeOutline, writePageTags } from "./outline-ops";
import * as mupdf from "mupdf";
import type { OcrLine } from "../model/ocr";
import { sameArea } from "../model/text-edit";
import { writeTextLayer } from "./text-layer";
import { findContentBounds } from "./content-bounds";
import { renderGray, skewPageContent } from "./deskew-ops";
import { copyAnnotations, detachPages, hasAnnotations, readLinks, writeLinks, type PendingLink } from "./annots-ops";
import { bakeAreas } from "./bake-ops";
import { isErase, paintErased } from "./erase-ops";
import { fileGroups, isShown, pixmapOf } from "./hide-annots";
import { fillFields, finishForm, type FieldValues } from "./form-ops";
import { noFields, writeFields, type NewFields } from "./field-ops";
import { writeMarks, type AssetBytes } from "./marks-ops";
import type { Mark } from "../model/marks";
import { ALL_SHOWN, shownMarks, type Shown } from "../model/annots-shown";
import { randomOwnerPassword, saveOptions } from "./save-options";
import { PdfOpsError } from "./errors";
import { resaveScanPage } from "./resave";
import { bakeTextEdits, isEditText } from "./text-edit-ops";

export type PageBox = { x0: number; y0: number; x1: number; y1: number };

export type PageInfo = {
  index: number;
  width: number;
  height: number;
  /** Table of contents entries pointing at this page. */
  bookmarks?: { title: string; level: number }[];
  /** Page tags saved by PDFiner. */
  tags?: string[];
  /** The page has ordinary annotations. */
  annots?: true;
  /** The page has signatures or stamps. */
  signed?: true;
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
  const bookmarks = readBookmarks(doc);
  for (let index = 0; index < doc.countPages(); index++) {
    const [x0, y0, x1, y1] = doc.loadPage(index).getBounds();
    const found = bookmarks.get(index);
    const tags = readPageTags(doc, index);
    infos.push({ index, width: x1 - x0, height: y1 - y0, ...(found ? { bookmarks: found } : {}), ...(tags.length > 0 ? { tags } : {}), ...fileGroups(doc, index) });
  }
  return infos;
}

export type Rotation = 0 | 90 | 180 | 270;

const isRotation = (r: number): r is Rotation => r === 0 || r === 90 || r === 180 || r === 270;

/** Page `index` as a picture; only the `shown` annotations are drawn (see hide-annots.ts). */
export function renderPage(
  doc: mupdf.PDFDocument,
  index: number,
  scale: number,
  rotation: Rotation = 0,
  shown: Shown = ALL_SHOWN,
): RenderedPage {
  assertPage(doc, index);
  if (!(scale > 0 && scale <= MAX_RENDER_SCALE)) {
    throw new PdfOpsError("bad-scale", `Scale must be in (0, ${MAX_RENDER_SCALE}]`);
  }
  if (!isRotation(rotation)) {
    throw new PdfOpsError("bad-rotation", `Rotation must be 0, 90, 180 or 270`);
  }
  const matrix = mupdf.Matrix.concat(mupdf.Matrix.scale(scale, scale), mupdf.Matrix.rotate(rotation));
  const page = doc.loadPage(index);
  const pixmap = shown.annots && shown.signed ? page.toPixmap(matrix, mupdf.ColorSpace.DeviceRGB, false, true) : pixmapOf(page, matrix, shown);
  return {
    width: pixmap.getWidth(),
    height: pixmap.getHeight(),
    png: pixmap.asPNG(),
  };
}

/**
 * Saves `doc`; with a `password`, the file is encrypted and needs it to open.
 * A `locked` file opens as before but tells other apps not to change it.
 */
export function savePdf(doc: mupdf.PDFDocument, password?: string, locked = false): Uint8Array {
  const buffer = doc.saveToBuffer(saveOptions(password, locked ? randomOwnerPassword() : undefined));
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
  /** Recognized text, in the unrotated page space; saved as invisible text. */
  ocr?: readonly OcrLine[];
  /** Table of contents entries pointing at this page. */
  bookmarks?: readonly { title: string; level: number }[];
  /** Page tags. */
  tags?: readonly string[];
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
  /** Leaves out the groups not shown, both the file's own and new ones; page edits such as whiteouts stay. */
  shown?: Shown;
  /** A copy to send out: annotations and form fields become part of the page, and other apps may not change it. */
  final?: boolean;
  /** Encrypt the file with this password (AES-256); none means no password. */
  password?: string;
};

/** Each source page's first place in the output, for links between pages. */
function outPlaces(pages: readonly ComposePage[]) {
  const places = new Map<mupdf.PDFDocument, Map<number, number>>();
  pages.forEach(({ doc, srcIndex }, i) => {
    const byPage = places.get(doc) ?? new Map<number, number>();
    if (!byPage.has(srcIndex)) byPage.set(srcIndex, i);
    places.set(doc, byPage);
  });
  return (doc: mupdf.PDFDocument, srcIndex: number) => places.get(doc)?.get(srcIndex);
}

/** Turns page `i` of `out` by `rotation` more. */
function addRotation(out: mupdf.PDFDocument, i: number, rotation: Rotation): void {
  if (rotation === 0) return;
  const pageObj = out.findPage(i);
  const current = pageObj.getInheritable("Rotate");
  const base = current.isNumber() ? current.asNumber() : 0;
  pageObj.put("Rotate", (((base + rotation) % 360) + 360) % 360);
}

/** Recognized lines that were rewritten are left out: their old text must not stay hidden in the file. */
function withoutRewritten(ocr: readonly OcrLine[], marks: readonly Mark[]): OcrLine[] {
  const edited = marks.filter(isEditText).map((m) => m.rect);
  return ocr.filter((l) => !edited.some((r) => sameArea(r, { x: l.x, y: l.y, width: l.w, height: l.h })));
}

type Shared = {
  out: mupdf.PDFDocument;
  /** One graft map per source so shared fonts/images are copied once. */
  maps: Map<mupdf.PDFDocument, mupdf.PDFGraftMap>;
  used: Set<number>;
  links: PendingLink[];
  /** Form fields drawn in PDFiner. */
  made: NewFields;
  options: ComposeOptions;
  /** Substitute fonts were embedded whole; cut them down before saving. */
  subset?: boolean;
};

function addPage(s: Shared, { doc, srcIndex, rotation, crop, skew, marks: allMarks, ocr, tags }: ComposePage, i: number): void {
  assertPage(doc, srcIndex);
  if (!isRotation(rotation)) {
    throw new PdfOpsError("bad-rotation", `Rotation must be 0, 90, 180 or 270`);
  }
  const { out, options } = s;
  const { shown = ALL_SHOWN } = options;
  const marks = allMarks && shownMarks(allMarks, shown);
  const map = s.maps.get(doc) ?? out.newGraftMap();
  s.maps.set(doc, map);
  map.graftPage(-1, doc, srcIndex);
  // Order matters: deskew and crop work in the unrotated page space.
  if (skew) skewPageContent(out, i, skew);
  const erased = marks?.filter(isErase) ?? [];
  paintErased(out, i, erased);
  const baked = bakeAreas(out, i, marks ?? []);
  const edited = bakeTextEdits(out, i, marks ?? [], options.assets ?? {});
  if (edited !== "none") s.subset = true;
  // Re-saving keeps the page space; pages with annotations are left as they are.
  const resave = erased.length > 0 || baked || edited === "cover" || (skew && options.resaveImages);
  if (resave && !hasAnnotations(doc, srcIndex)) resaveScanPage(out, i);
  if (ocr) writeTextLayer(out, i, withoutRewritten(ocr, marks ?? []));
  copyAnnotations(out, map, doc, srcIndex, i, s.used, (a) => isShown(a, shown));
  s.links.push(...readLinks(doc, srcIndex, i));
  // Marks go in before the crop changes the page boxes, so their rects
  // stay in the source page space they were drawn in.
  if (marks) writeMarks(out, i, marks, options.assets ?? {}, options.flatten || options.final);
  if (marks) writeFields(out, i, marks, s.made);
  if (crop) cropPage(out, i, crop);
  addRotation(out, i, rotation);
  writePageTags(out, i, tags);
}

export function composePdf(pages: readonly ComposePage[], options: ComposeOptions = {}): Uint8Array {
  if (pages.length === 0) throw new PdfOpsError("empty-output", "No pages to write");
  const s: Shared = { out: new mupdf.PDFDocument(), maps: new Map(), used: new Set(), links: [], made: noFields(), options };
  const restores = [...new Set(pages.map((p) => p.doc))].map(detachPages);
  try {
    pages.forEach((page, i) => addPage(s, page, i));
    restores.forEach((restore) => restore());
    restores.length = 0;
    writeLinks(s.out, s.links, outPlaces(pages));
    writeOutline(s.out, outlineTree(pages.flatMap((p, pageIndex) => (p.bookmarks ?? []).map((b) => ({ ...b, pageIndex })))));
    finishForm(s.out, s.maps, s.made);
    pages.forEach(({ fields }, i) => fields && fillFields(s.out, i, fields));
    if (options.flatten || options.final) s.out.bake(true, options.final === true);
    if (s.subset) s.out.subsetFonts();
    return savePdf(s.out, options.password, options.final);
  } finally {
    restores.forEach((restore) => restore());
    s.maps.forEach((m) => m.destroy());
    s.out.destroy();
  }
}
