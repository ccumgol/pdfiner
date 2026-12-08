// Optional deskew output: instead of keeping the original scan image under a
// rotation, draw the straightened page into a new image and store that.
// Rules: keep the source image's DPI; JPEG sources become JPEG quality 90;
// 1-bit sources stay 1-bit and lossless (mupdf writes them as CCITT G4 when
// saving with "compress"); others are stored losslessly; the
// corners uncovered by the rotation are white. Only pages that are plain
// scans (images, no text, no annotations) are re-saved; others are skipped.
import * as mupdf from "mupdf";

const JPEG_QUALITY = 90;
const MIN_DPI = 72;
const MAX_DPI = 1200;
const BILEVEL_THRESHOLD = 128;

export type ScanKind = "jpeg" | "bilevel" | "lossless";

export type ScanInfo = { kind: ScanKind; dpi: number; gray: boolean };

const isImage = (x: mupdf.PDFObject) => x.get("Subtype").toString() === "/Image";

function filterNames(img: mupdf.PDFObject): string[] {
  const f = img.get("Filter");
  if (f.isArray()) {
    const names: string[] = [];
    f.forEach((n) => names.push(n.toString()));
    return names;
  }
  return f.isNull() ? [] : [f.toString()];
}

/** What kind of scan page `i` is, or null if it is not a plain scan. */
export function scanInfo(doc: mupdf.PDFDocument, i: number): ScanInfo | null {
  const pageObj = doc.findPage(i);
  if (!pageObj.get("Annots").isNull()) return null;
  const res = pageObj.getInheritable("Resources");
  const fonts = res.get("Font");
  if (fonts.isDictionary() && fonts.length > 0) return null;
  let biggest: mupdf.PDFObject | null = null;
  res.get("XObject").forEach((x) => {
    const area = x.get("Width").asNumber() * x.get("Height").asNumber();
    if (isImage(x) && (!biggest || area > biggest.get("Width").asNumber() * biggest.get("Height").asNumber())) biggest = x;
  });
  if (!biggest) return null;
  const img = biggest as mupdf.PDFObject;
  const [x0, y0, x1, y1] = doc.loadPage(i).getBounds();
  const longPx = Math.max(img.get("Width").asNumber(), img.get("Height").asNumber());
  const dpi = Math.min(MAX_DPI, Math.max(MIN_DPI, Math.round(longPx / (Math.max(x1 - x0, y1 - y0) / 72))));
  const bilevel = img.get("ImageMask").asBoolean() || img.get("BitsPerComponent").asNumber() === 1;
  const kind: ScanKind = bilevel ? "bilevel" : filterNames(img).includes("/DCTDecode") ? "jpeg" : "lossless";
  // The colour space may be an indirect ICC profile, so ask the decoded image.
  const gray = bilevel || doc.loadImage(img).getColorSpace()?.isGray() === true;
  return { kind, dpi, gray };
}

/** Packs a gray pixmap into 1-bit rows (1 = white), as PDF expects. */
function packBits(pix: mupdf.Pixmap): Uint8Array {
  const w = pix.getWidth();
  const h = pix.getHeight();
  const stride = pix.getStride();
  const src = pix.getPixels();
  const rowBytes = Math.ceil(w / 8);
  const out = new Uint8Array(rowBytes * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[y * stride + x] >= BILEVEL_THRESHOLD) out[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return out;
}

function encode(doc: mupdf.PDFDocument, pix: mupdf.Pixmap, kind: ScanKind): mupdf.PDFObject {
  if (kind === "jpeg") return doc.addImage(new mupdf.Image(pix.asJPEG(JPEG_QUALITY, false)));
  if (kind === "lossless") return doc.addImage(new mupdf.Image(pix));
  return doc.addStream(packBits(pix), {
    Type: "XObject",
    Subtype: "Image",
    Width: pix.getWidth(),
    Height: pix.getHeight(),
    ColorSpace: "DeviceGray",
    BitsPerComponent: 1,
  });
}

/**
 * Replaces page `i` with one straightened image of what it currently shows
 * (including any deskew rotation). Returns false, changing nothing, when the
 * page is not a plain scan.
 */
export function resaveScanPage(doc: mupdf.PDFDocument, i: number): boolean {
  const info = scanInfo(doc, i);
  if (!info) return false;
  const page = doc.loadPage(i);
  const [x0, y0, x1, y1] = page.getBounds();
  const [w, h] = [x1 - x0, y1 - y0];
  const s = info.dpi / 72;
  const cs = info.gray ? mupdf.ColorSpace.DeviceGray : mupdf.ColorSpace.DeviceRGB;
  const pix = page.toPixmap(mupdf.Matrix.scale(s, s), cs, false, true);
  try {
    const image = encode(doc, pix, info.kind);
    const pageObj = doc.findPage(i);
    // The new image already shows the page upright, so reset the geometry.
    pageObj.put("MediaBox", [0, 0, w, h]);
    ["CropBox", "TrimBox", "BleedBox", "ArtBox"].forEach((box) => pageObj.delete(box));
    pageObj.put("Rotate", 0);
    pageObj.put("Resources", doc.addObject({ XObject: { Im0: image } }));
    pageObj.put("Contents", doc.addStream(`q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`, {}));
    return true;
  } finally {
    pix.destroy();
  }
}
