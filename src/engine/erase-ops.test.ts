import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import type { EraseMark, Mark } from "../model/marks";
import { makePdf } from "../test/fixtures";
import { makeScanPdf } from "../test/scan-fixtures";
import { composePdf, openPdf } from "./pdf-ops";

// The scan fixture's first text lines sit at 108 pt and about 121 pt.
const LINE_Y = 121;
const stroke: EraseMark = { id: "e1", kind: "erase", strokes: [[{ x: 150, y: LINE_Y }, { x: 450, y: LINE_Y }]], width: 12 };

/** Gray level (0 black .. 255 white) of the rendered page at a page-space point. */
function grayAt(bytes: Uint8Array, x: number, y: number): number {
  const pix = openPdf(bytes).loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, false, true);
  return pix.getPixels()[Math.round(y) * pix.getStride() + Math.round(x)];
}
const contentsOf = (bytes: Uint8Array) => {
  const c = openPdf(bytes).findPage(0).get("Contents");
  const parts: string[] = [];
  if (c.isArray()) c.forEach((p) => parts.push(p.readStream().asString()));
  else parts.push(c.readStream().asString());
  return parts.join("\n");
};
const save = (src: Uint8Array, marks: Mark[], extra: { skew?: number } = {}) =>
  composePdf([{ doc: openPdf(src), srcIndex: 0, rotation: 0, marks, ...extra }]);

describe("the eraser", () => {
  it("paints the scan picture itself white where it was rubbed", () => {
    const src = makeScanPdf("jpeg", 0);
    expect(grayAt(src, 300, LINE_Y)).toBeLessThan(128);
    const out = save(src, [stroke]);
    expect(grayAt(out, 300, LINE_Y)).toBeGreaterThan(230);
    expect(grayAt(out, 300, 134)).toBeLessThan(128); // the next line is left alone
    // Re-saved as one picture: no white strokes drawn over it.
    expect(contentsOf(out)).toMatch(/^q [\d.]+ 0 0 [\d.]+ 0 0 cm \/Im0 Do Q$/);
    expect(openPdf(out).loadPage(0).getAnnotations()).toHaveLength(0);
  });

  it("keeps 1-bit scans 1-bit", () => {
    const out = save(makeScanPdf("bilevel", 0), [stroke]);
    const xobjects = openPdf(out).findPage(0).getInheritable("Resources").get("XObject");
    const bpc: number[] = [];
    xobjects.forEach((x) => bpc.push(x.get("BitsPerComponent").asNumber()));
    expect(bpc).toEqual([1]);
    expect(grayAt(out, 300, LINE_Y)).toBeGreaterThan(230);
  });

  it("covers other pages with white that is part of the page, not a note", () => {
    const text: EraseMark = { ...stroke, strokes: [[{ x: 72, y: 85 }, { x: 200, y: 85 }]], width: 30 };
    const out = save(makePdf(1), [text]);
    expect(grayAt(out, 100, 85)).toBe(255);
    expect(openPdf(out).loadPage(0).getAnnotations()).toHaveLength(0);
    expect(contentsOf(out)).toContain("1 G");
  });

  it("follows a deskewed page, where marks are drawn on the straightened view", () => {
    const out = save(makeScanPdf("jpeg", 0), [stroke], { skew: 1 });
    expect(grayAt(out, 300, LINE_Y)).toBeGreaterThan(230);
  });
});
