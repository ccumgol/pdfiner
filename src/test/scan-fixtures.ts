// Scan-like test PDFs: one full-page image of text lines tilted `deg`
// degrees clockwise, stored as JPEG, 1-bit or lossless (Flate) color.
import * as mupdf from "mupdf";
import { LETTER } from "./fixtures";

export const SCAN_DPI = 100;
const W = Math.round((612 / 72) * SCAN_DPI);
const H = Math.round((792 / 72) * SCAN_DPI);

function drawLines(pix: mupdf.Pixmap, deg: number): void {
  const px = pix.getPixels();
  const n = pix.getNumberOfComponents();
  const stride = pix.getStride();
  px.fill(255);
  const tan = Math.tan((deg * Math.PI) / 180);
  for (let line = 150; line < H - 150; line += 18) {
    for (let x = 100; x < W - 100; x++) {
      const y0 = Math.round(line + (x - W / 2) * tan);
      for (let t = 0; t < 3; t++) for (let c = 0; c < n; c++) px[(y0 + t) * stride + x * n + c] = 30;
    }
  }
}

function bits(pix: mupdf.Pixmap): Uint8Array {
  const rowBytes = Math.ceil(W / 8);
  const out = new Uint8Array(rowBytes * H);
  const px = pix.getPixels();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[y * pix.getStride() + x] >= 128) out[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
  return out;
}

export function makeScanPdf(kind: "jpeg" | "bilevel" | "lossless", deg: number): Uint8Array {
  const gray = kind !== "lossless";
  const cs = gray ? mupdf.ColorSpace.DeviceGray : mupdf.ColorSpace.DeviceRGB;
  const pix = new mupdf.Pixmap(cs, [0, 0, W, H], false);
  drawLines(pix, deg);
  const doc = new mupdf.PDFDocument();
  const image =
    kind === "jpeg"
      ? doc.addImage(new mupdf.Image(pix.asJPEG(90, false)))
      : kind === "lossless"
        ? doc.addImage(new mupdf.Image(pix))
        : doc.addStream(bits(pix), { Type: "XObject", Subtype: "Image", Width: W, Height: H, ColorSpace: "DeviceGray", BitsPerComponent: 1 });
  const resources = doc.addObject({ XObject: { Im0: image } });
  doc.insertPage(-1, doc.addPage(LETTER, 0, resources, "q 612 0 0 792 0 0 cm /Im0 Do Q"));
  const buffer = doc.saveToBuffer("compress");
  try {
    return buffer.asUint8Array().slice();
  } finally {
    buffer.destroy();
    doc.destroy();
    pix.destroy();
  }
}
