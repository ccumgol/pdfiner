// Pictures as pages and pages as pictures. A PNG, JPEG, GIF, BMP or TIFF
// opened or inserted becomes a PDF (a GIF's first frame; every page of a
// TIFF), and pages can
// be written out as PNG or JPEG files.
import * as mupdf from "mupdf";
import { PdfOpsError } from "./errors";
import { addImagePage, imagesToPdf } from "./scan-to-pdf";
import { savePdf } from "./pdf-ops";

const POINTS_PER_INCH = 72;
/** A picture's page is never longer than a Letter page (11 in) unless its own resolution makes it smaller. */
const MAX_PAGE_INCHES = 11;
const MIN_DPI = 72;
const MAX_DPI = 2400;
/** Exported pictures stay under this many pixels (about 12,000 × 8,000). */
const MAX_EXPORT_PIXELS = 100_000_000;
const JPEG_QUALITY = 90;

export type PictureFormat = "png" | "jpeg";

const startsWith = (bytes: Uint8Array, magic: readonly number[], at = 0) =>
  bytes.length >= at + magic.length && magic.every((b, i) => bytes[at + i] === b);

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

const MAGICS: readonly (readonly number[])[] = [
  [0x89, 0x50, 0x4e, 0x47], // PNG
  [0xff, 0xd8, 0xff], // JPEG
  ascii("GIF8"),
  ascii("BM"),
  [0x49, 0x49, 0x2a, 0x00], // TIFF, little-endian
  [0x4d, 0x4d, 0x00, 0x2a], // TIFF, big-endian
];

/** True for the picture files that can be opened as pages. */
export function isPictureBytes(bytes: Uint8Array): boolean {
  return MAGICS.some((m) => startsWith(bytes, m));
}

/**
 * The resolution a picture is placed at: its own (often 72 or 96 for photos
 * and screenshots), raised so the page fits within a Letter page's length.
 */
export function pictureDpi(widthPx: number, heightPx: number, ownDpi: number): number {
  const base = Number.isFinite(ownDpi) && ownDpi > 0 ? ownDpi : MIN_DPI;
  const fit = Math.max(widthPx, heightPx) / MAX_PAGE_INCHES;
  return Math.min(MAX_DPI, Math.max(MIN_DPI, base, fit));
}

const isTiff = (bytes: Uint8Array) => startsWith(bytes, MAGICS[4]) || startsWith(bytes, MAGICS[5]);

/** Pages of a TIFF with several pages, each drawn at its own pixel size; null for a one-page TIFF. */
function tiffPages(bytes: Uint8Array, dpi: number): Uint8Array | null {
  const tiff = mupdf.Document.openDocument(bytes, "image/tiff");
  const out = new mupdf.PDFDocument();
  try {
    const count = tiff.countPages();
    if (count < 2) return null;
    const scale = dpi / POINTS_PER_INCH;
    for (let i = 0; i < count; i++) {
      const page = tiff.loadPage(i);
      const pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
      const image = new mupdf.Image(pixmap);
      addImagePage(out, image, dpi);
      image.destroy();
      pixmap.destroy();
      page.destroy();
    }
    return savePdf(out);
  } finally {
    out.destroy();
    tiff.destroy();
  }
}

/**
 * A PDF showing the picture, one page per picture, stored as it came (a JPEG
 * stays a JPEG). A TIFF with several pages gives one page each.
 */
export function pictureToPdf(bytes: Uint8Array): Uint8Array {
  let image: mupdf.Image;
  try {
    image = new mupdf.Image(bytes);
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    throw new PdfOpsError("bad-image", `The picture cannot be read: ${why}`);
  }
  try {
    const dpi = pictureDpi(image.getWidth(), image.getHeight(), image.getXResolution());
    return (isTiff(bytes) ? tiffPages(bytes, dpi) : null) ?? imagesToPdf([bytes], dpi);
  } finally {
    image.destroy();
  }
}

/** The scale (pixels per point) for `dpi`, lowered when the picture would be too large. */
export function exportScale(width: number, height: number, dpi: number): number {
  const scale = dpi / POINTS_PER_INCH;
  const pixels = width * scale * height * scale;
  return pixels <= MAX_EXPORT_PIXELS ? scale : Math.sqrt(MAX_EXPORT_PIXELS / (width * height));
}

/** One page as a PNG or JPEG picture at `dpi`, on white. */
export function pagePicture(doc: mupdf.PDFDocument, index: number, dpi: number, format: PictureFormat): Uint8Array {
  const page = doc.loadPage(index);
  try {
    const [x0, y0, x1, y1] = page.getBounds();
    const scale = exportScale(x1 - x0, y1 - y0, dpi);
    const pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
    try {
      return format === "png" ? pixmap.asPNG() : pixmap.asJPEG(JPEG_QUALITY);
    } finally {
      pixmap.destroy();
    }
  } finally {
    page.destroy();
  }
}
