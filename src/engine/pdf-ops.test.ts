import { describe, expect, it } from "vitest";
import { makePdf } from "../test/fixtures";
import { getPageInfos, isPdfBytes, openPdf, PdfOpsError, renderPage, savePdf } from "./pdf-ops";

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
