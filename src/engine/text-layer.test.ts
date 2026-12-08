import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import type { OcrLine } from "../model/ocr";
import { makeScanPdf } from "../test/scan-fixtures";
import { handlers, EngineState } from "./handlers";
import { composePdf, openPdf } from "./pdf-ops";

const LINE: OcrLine = { text: "주일 예배 Sunday", x: 100, y: 200, w: 240, h: 20 };

const save = (src: Uint8Array, ocr: OcrLine[], extra: { rotation?: 0 | 90; skew?: number } = {}) =>
  composePdf([{ doc: openPdf(src), srcIndex: 0, rotation: extra.rotation ?? 0, ocr, ...(extra.skew ? { skew: extra.skew } : {}) }]);

/** Text found inside a page-space rect of the saved page. */
function textIn(bytes: Uint8Array, rect: mupdf.Rect): string {
  const stext = openPdf(bytes).loadPage(0).toStructuredText("");
  const found: string[] = [];
  stext.walk({
    onChar(c, _origin, _font, _size, quad) {
      const [cx, cy] = [(quad[0] + quad[6]) / 2, (quad[1] + quad[7]) / 2];
      if (cx >= rect[0] && cx <= rect[2] && cy >= rect[1] && cy <= rect[3]) found.push(c);
    },
  });
  return found.join("");
}

const grayPixels = (bytes: Uint8Array) =>
  openPdf(bytes).loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, false, true).getPixels();

describe("the OCR text layer", () => {
  it("makes recognized text searchable where it was found", () => {
    const out = save(makeScanPdf("jpeg", 0), [LINE]);
    const text = textIn(out, [LINE.x - 5, LINE.y - 5, LINE.x + LINE.w + 5, LINE.y + LINE.h + 5]);
    expect(text.replace(/\s/g, "")).toBe("주일예배Sunday");
  });

  it("draws nothing visible", () => {
    const src = makeScanPdf("jpeg", 0);
    expect(grayPixels(save(src, [LINE]))).toEqual(grayPixels(save(src, [])));
  });

  it("stays on its words on a turned page", () => {
    const out = save(makeScanPdf("jpeg", 0), [LINE], { rotation: 90 });
    const page = openPdf(out).loadPage(0);
    const [w] = [page.getBounds()[2]];
    // A quarter turn clockwise moves page point (x, y) to (w - y, x).
    const rect: mupdf.Rect = [w - LINE.y - LINE.h - 5, LINE.x - 5, w - LINE.y + 5, LINE.x + LINE.w + 5];
    expect(textIn(out, rect).replace(/\s/g, "")).toBe("주일예배Sunday");
  });

  it("gives OCR a picture only for pages without text", () => {
    const state = new EngineState();
    const scan = handlers.open(state, { bytes: makeScanPdf("jpeg", 0) });
    const res = handlers.ocrPicture(state, { docId: scan.docId, index: 0, dpi: 72 });
    expect(res.hasText).toBe(false);
    const withText = handlers.open(state, { bytes: save(makeScanPdf("jpeg", 0), [LINE]) });
    expect(handlers.ocrPicture(state, { docId: withText.docId, index: 0, dpi: 72 }).hasText).toBe(true);
  });
});
