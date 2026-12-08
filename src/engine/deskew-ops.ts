// Deskew on top of mupdf. The default way is lossless: the page's content
// is wrapped in a small rotation (q … cm … Q) about the page centre, so the
// original images and text stay untouched. Angles are in degrees, clockwise
// on screen, and describe the correction to apply.
import * as mupdf from "mupdf";
import { findContentBounds } from "./content-bounds";
import { PdfOpsError } from "./errors";
import { MAX_SKEW_DEG } from "../model/skew";
import type { Rotation } from "./pdf-ops";
import { detectTilt } from "./skew-detect";
/** Resolution for tilt detection: long enough text lines for ~0.1 degree. */
const TILT_DPI = 150;

export function assertSkew(deg: number): void {
  if (!(Number.isFinite(deg) && Math.abs(deg) <= MAX_SKEW_DEG)) {
    throw new PdfOpsError("bad-skew", `Skew must be within ±${MAX_SKEW_DEG} degrees`);
  }
}

/** Rotation by `deg` about the centre of `bounds`, in page (fz) space. */
export function rotationAboutCenter(bounds: mupdf.Rect, deg: number): mupdf.Matrix {
  const cx = (bounds[0] + bounds[2]) / 2;
  const cy = (bounds[1] + bounds[3]) / 2;
  return mupdf.Matrix.concat(
    mupdf.Matrix.concat(mupdf.Matrix.translate(-cx, -cy), mupdf.Matrix.rotate(deg)),
    mupdf.Matrix.translate(cx, cy),
  );
}

/** The same rotation expressed in the page's PDF space (for a content `cm`). */
function pdfSpaceRotation(page: mupdf.PDFPage, deg: number): mupdf.Matrix {
  const ctm = page.getTransform();
  const inPage = rotationAboutCenter(page.getBounds(), deg);
  return mupdf.Matrix.concat(mupdf.Matrix.concat(ctm, inPage), mupdf.Matrix.invert(ctm));
}

const num = (v: number) => (Math.abs(v) < 1e-9 ? "0" : v.toFixed(6));

/** Rotates everything drawn on page `i` of `doc` by `deg` about the page centre. */
export function skewPageContent(doc: mupdf.PDFDocument, i: number, deg: number): void {
  assertSkew(deg);
  if (deg === 0) return;
  const m = pdfSpaceRotation(doc.loadPage(i), deg);
  const pre = doc.addStream(`q ${m.map(num).join(" ")} cm\n`, {});
  const post = doc.addStream("\nQ\n", {});
  const pageObj = doc.findPage(i);
  const old = pageObj.get("Contents");
  const contents = doc.newArray();
  contents.push(pre);
  if (old.isArray()) old.forEach((part) => contents.push(part));
  else if (!old.isNull()) contents.push(old);
  contents.push(post);
  pageObj.put("Contents", contents);
}

/**
 * Renders page `index` in gray at `dpi`, rotated by `deg` about its centre,
 * then turned by `quarter` (the page's extra rotation, a multiple of 90).
 */
export function renderGray(doc: mupdf.PDFDocument, index: number, dpi: number, deg = 0, quarter: Rotation = 0): mupdf.Pixmap {
  const page = doc.loadPage(index);
  const scale = mupdf.Matrix.scale(dpi / 72, dpi / 72);
  const skewed = deg === 0 ? scale : mupdf.Matrix.concat(rotationAboutCenter(page.getBounds(), deg), scale);
  const matrix = quarter === 0 ? skewed : mupdf.Matrix.concat(skewed, mupdf.Matrix.rotate(quarter));
  return page.toPixmap(matrix, mupdf.ColorSpace.DeviceGray, false, true);
}

/**
 * The correction (degrees, clockwise) that straightens the text on page
 * `index`, or null when there is too little text to tell. Only the content
 * area is used, so scanner borders do not count as lines.
 */
export function detectSkew(doc: mupdf.PDFDocument, index: number, rotation: Rotation = 0): number | null {
  if (!Number.isInteger(index) || index < 0 || index >= doc.countPages()) {
    throw new PdfOpsError("page-out-of-range", `Page ${index} is outside 0..${doc.countPages() - 1}`);
  }
  // Measured as the page is shown: text of a landscape sheet scanned
  // upright only runs across once the page is turned. A quarter turn does
  // not change the correction angle.
  const pixmap = renderGray(doc, index, TILT_DPI, 0, rotation);
  try {
    const image = {
      pixels: pixmap.getPixels(),
      width: pixmap.getWidth(),
      height: pixmap.getHeight(),
      stride: pixmap.getStride(),
    };
    const region = findContentBounds(image);
    if (!region) return null;
    const tilt = detectTilt(image, region);
    return tilt === null ? null : -tilt || 0; // "|| 0" turns -0 into 0
  } finally {
    pixmap.destroy();
  }
}
