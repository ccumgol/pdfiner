// Renders part of a page's own content (no annotations) into plain RGB
// pixels, for the mosaic and the magnifier.
import * as mupdf from "mupdf";
import type { CropRect } from "../model/crop";
import type { Pixels } from "../model/pixels";

/** Pixels of a rendered area and the page rect they really cover (whole pixels). */
export type AreaPixels = Pixels & { readonly area: CropRect };

/**
 * The page content inside `rect` (page space) at `pxPerPt` pixels per
 * point, on white. The area grows to whole pixels; `area` says by how much.
 */
export function renderArea(page: mupdf.PDFPage, rect: CropRect, pxPerPt: number): AreaPixels {
  const x0 = Math.floor(rect.x * pxPerPt);
  const y0 = Math.floor(rect.y * pxPerPt);
  const x1 = Math.max(x0 + 1, Math.ceil((rect.x + rect.width) * pxPerPt));
  const y1 = Math.max(y0 + 1, Math.ceil((rect.y + rect.height) * pxPerPt));
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [x0, y0, x1, y1], false);
  try {
    pixmap.clear(255);
    const device = new mupdf.DrawDevice(mupdf.Matrix.identity, pixmap);
    try {
      page.runPageContents(device, mupdf.Matrix.scale(pxPerPt, pxPerPt));
      device.close();
    } finally {
      device.destroy();
    }
    const width = x1 - x0;
    const height = y1 - y0;
    const stride = pixmap.getStride();
    const raw = pixmap.getPixels();
    const data = new Uint8Array(width * height * 3);
    for (let y = 0; y < height; y++) data.set(raw.subarray(y * stride, y * stride + width * 3), y * width * 3);
    const area = { x: x0 / pxPerPt, y: y0 / pxPerPt, width: width / pxPerPt, height: height / pxPerPt };
    return { data, width, height, channels: 3, area };
  } finally {
    pixmap.destroy();
  }
}

/** A mupdf image of RGB pixels. */
export function imageOf(p: Pixels): mupdf.Image {
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, p.width, p.height], false);
  try {
    const stride = pixmap.getStride();
    const target = pixmap.getPixels();
    for (let y = 0; y < p.height; y++) {
      target.set(p.data.subarray(y * p.width * 3, (y + 1) * p.width * 3), y * stride);
    }
    return new mupdf.Image(pixmap);
  } finally {
    pixmap.destroy();
  }
}
