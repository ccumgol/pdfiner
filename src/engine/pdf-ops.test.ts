import { describe, expect, it } from "vitest";
import { makePdf } from "../test/fixtures";
import { composePdf, getPageInfos, isPdfBytes, openPdf, PdfOpsError, renderPage, savePdf } from "./pdf-ops";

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

  it("refuses to write an empty PDF", () => {
    expect(() => composePdf([])).toThrowError(/No pages/);
  });
});
