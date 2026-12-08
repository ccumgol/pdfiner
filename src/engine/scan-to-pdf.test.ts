import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import { openPdf } from "./pdf-ops";
import { imagesToPdf } from "./scan-to-pdf";

/** A white gray image of `w` x `h` pixels, encoded as PNG or JPEG. */
function scanImage(w: number, h: number, format: "png" | "jpeg"): Uint8Array {
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [0, 0, w, h], false);
  pix.clear(255);
  const bytes = format === "png" ? pix.asPNG() : pix.asJPEG(90, false);
  pix.destroy();
  return bytes;
}

describe("imagesToPdf", () => {
  it("makes one page per image, sized by the resolution", () => {
    const pdf = imagesToPdf([scanImage(850, 1100, "jpeg"), scanImage(300, 600, "png")], 100);
    const doc = openPdf(pdf);
    expect(doc.countPages()).toBe(2);
    expect(doc.loadPage(0).getBounds()).toEqual([0, 0, 612, 792]);
    expect(doc.loadPage(1).getBounds()).toEqual([0, 0, 216, 432]);
    doc.destroy();
  });

  it("keeps JPEG data as JPEG", () => {
    const doc = openPdf(imagesToPdf([scanImage(100, 100, "jpeg")], 300));
    const filter = doc.findPage(0).get("Resources").get("XObject").get("Im0").get("Filter").toString();
    expect(filter).toBe("/DCTDecode");
    doc.destroy();
  });

  it("rejects an empty scan, a bad resolution and data that is not an image", () => {
    expect(() => imagesToPdf([], 300)).toThrowError(/no pages/);
    expect(() => imagesToPdf([scanImage(10, 10, "png")], 0)).toThrowError(/resolution/);
    expect(() => imagesToPdf([new Uint8Array([1, 2, 3])], 300)).toThrowError(/page 1 is not a readable image/);
  });
});
