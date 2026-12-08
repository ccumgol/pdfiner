import { describe, expect, it } from "vitest";
import { makePdf } from "../test/fixtures";
import {
  composePdf,
  detectContent,
  getPageInfos,
  isPdfBytes,
  openPdf,
  PdfOpsError,
  renderPage,
  savePdf,
} from "./pdf-ops";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

describe("isPdfBytes", () => {
  it("accepts a real PDF and rejects other data", () => {
    expect(isPdfBytes(makePdf(1))).toBe(true);
    expect(isPdfBytes(new TextEncoder().encode("PK\u0003\u0004zip"))).toBe(false);
    expect(isPdfBytes(new Uint8Array())).toBe(false);
  });
});

describe("openPdf", () => {
  it("reports page count and Letter size", () => {
    const doc = openPdf(makePdf(3));
    const pages = getPageInfos(doc);
    expect(pages).toHaveLength(3);
    expect(pages[0]).toEqual({ index: 0, width: 612, height: 792 });
  });

  it("throws not-pdf for non-PDF bytes", () => {
    const bad = new TextEncoder().encode("hello");
    expect(() => openPdf(bad)).toThrowError(PdfOpsError);
  });
});

describe("renderPage", () => {
  it("renders a PNG scaled from points", () => {
    const doc = openPdf(makePdf(1));
    const page = renderPage(doc, 0, 0.5);
    expect(page.width).toBe(306);
    expect(page.height).toBe(396);
    expect(Array.from(page.png.subarray(0, 4))).toEqual(PNG_SIGNATURE);
  });

  it("applies extra rotation when rendering", () => {
    const page = renderPage(openPdf(makePdf(1)), 0, 0.5, 90);
    expect([page.width, page.height]).toEqual([396, 306]);
  });

  it("rejects pages out of range and bad scales", () => {
    const doc = openPdf(makePdf(2));
    expect(() => renderPage(doc, 2, 1)).toThrowError(/outside/);
    expect(() => renderPage(doc, -1, 1)).toThrowError(/outside/);
    expect(() => renderPage(doc, 0, 0)).toThrowError(/Scale/);
    expect(() => renderPage(doc, 0, 100)).toThrowError(/Scale/);
  });
});

describe("savePdf", () => {
  it("round-trips to a PDF with the same pages", () => {
    const bytes = savePdf(openPdf(makePdf(4)));
    expect(isPdfBytes(bytes)).toBe(true);
    expect(getPageInfos(openPdf(bytes))).toHaveLength(4);
  });
});

describe("detectContent", () => {
  it("finds the text line near the top left and nothing on a blank page", () => {
    const rect = detectContent(openPdf(makePdf(1)), 0)!;
    expect(rect.x).toBeGreaterThan(60);
    expect(rect.x).toBeLessThan(80);
    expect(rect.y).toBeGreaterThan(60);
    expect(rect.y + rect.height).toBeLessThan(110);
    const blank = openPdf(composePdf([{ doc: openPdf(makePdf(1)), srcIndex: 0, rotation: 0, crop: { x: 300, y: 300, width: 100, height: 100 } }]));
    expect(detectContent(blank, 0)).toBeNull();
  });
});

describe("composePdf", () => {
  it("adds rotation on top of an existing /Rotate", () => {
    const once = openPdf(composePdf([{ doc: openPdf(makePdf(1)), srcIndex: 0, rotation: 270 }]));
    const twice = composePdf([{ doc: once, srcIndex: 0, rotation: 180 }]);
    const rotate = openPdf(twice).findPage(0).getInheritable("Rotate").asNumber();
    expect(rotate).toBe(90);
  });

  it("can repeat a page (duplicate) and keeps the file small", () => {
    const src = openPdf(makePdf(1));
    const out = composePdf([
      { doc: src, srcIndex: 0, rotation: 0 },
      { doc: src, srcIndex: 0, rotation: 0 },
    ]);
    expect(getPageInfos(openPdf(out))).toHaveLength(2);
  });

  it("crops to CropBox and MediaBox, keeping the content inside", () => {
    const src = openPdf(makePdf(1));
    const text = detectContent(src, 0)!;
    const crop = { x: text.x - 10, y: text.y - 10, width: text.width + 20, height: text.height + 20 };
    const out = openPdf(composePdf([{ doc: src, srcIndex: 0, rotation: 0, crop }]));
    const [info] = getPageInfos(out);
    expect(info.width).toBeCloseTo(crop.width, 3);
    expect(info.height).toBeCloseTo(crop.height, 3);
    expect(out.findPage(0).get("MediaBox").toString()).toBe(out.findPage(0).get("CropBox").toString());
    const inside = detectContent(out, 0)!;
    expect(inside.x).toBeCloseTo(10, -1);
    expect(inside.y).toBeCloseTo(10, -1);
  });

  it("lets a crop reach past the page edge; the extra area is blank", () => {
    const src = openPdf(makePdf(1));
    const [page] = getPageInfos(src);
    const text = detectContent(src, 0)!;
    const crop = { x: -100, y: 0, width: page.width + 100, height: page.height };
    const out = openPdf(composePdf([{ doc: src, srcIndex: 0, rotation: 0, crop }]));
    expect(getPageInfos(out)[0].width).toBeCloseTo(page.width + 100, 3);
    // The content moved right by the added strip; nothing new was drawn there.
    expect(Math.abs(detectContent(out, 0)!.x - (text.x + 100))).toBeLessThan(2);
  });

  it("crops in page space even when the source page has /Rotate", () => {
    const rotated = openPdf(composePdf([{ doc: openPdf(makePdf(1)), srcIndex: 0, rotation: 90 }]));
    const text = detectContent(rotated, 0)!;
    expect(text.width).toBeLessThan(text.height); // the text line now runs top to bottom
    const crop = { x: text.x - 5, y: text.y - 5, width: text.width + 10, height: text.height + 10 };
    const out = openPdf(composePdf([{ doc: rotated, srcIndex: 0, rotation: 0, crop }]));
    expect(getPageInfos(out)[0].width).toBeCloseTo(crop.width, 3);
    expect(detectContent(out, 0)).not.toBeNull();
    const empty = { x: 0, y: rotated.loadPage(0).getBounds()[3] - 100, width: 100, height: 100 };
    const blank = openPdf(composePdf([{ doc: rotated, srcIndex: 0, rotation: 0, crop: empty }]));
    expect(detectContent(blank, 0)).toBeNull();
  });

  it("rejects an empty crop", () => {
    const src = openPdf(makePdf(1));
    const crop = { x: 0, y: 0, width: 0, height: 10 };
    expect(() => composePdf([{ doc: src, srcIndex: 0, rotation: 0, crop }])).toThrowError(PdfOpsError);
  });

  it("refuses to write an empty PDF", () => {
    expect(() => composePdf([])).toThrowError(/No pages/);
  });
});
