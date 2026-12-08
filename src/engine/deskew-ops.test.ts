import { describe, expect, it } from "vitest";
import { makePdf, makeTiltedPdf } from "../test/fixtures";
import { detectSkew, skewPageContent } from "./deskew-ops";
import { composePdf, detectContent, openPdf, PdfOpsError } from "./pdf-ops";

const near = (actual: number | null, expected: number, tolerance = 0.15) =>
  expect(Math.abs((actual ?? 99) - expected)).toBeLessThanOrEqual(tolerance);

describe("detectSkew", () => {
  it("returns the correction for a page tilted 2 degrees clockwise", () => {
    near(detectSkew(openPdf(makeTiltedPdf(2)), 0), -2);
  });

  it("returns about 0 for a straight page and null for a blank one", () => {
    near(detectSkew(openPdf(makeTiltedPdf(0)), 0), 0);
    const blank = openPdf(composePdf([{ doc: openPdf(makePdf(1)), srcIndex: 0, rotation: 0, crop: { x: 300, y: 300, width: 100, height: 100 } }]));
    expect(detectSkew(blank, 0)).toBeNull();
  });
});

describe("detectSkew on a turned page", () => {
  it("measures a landscape sheet scanned upright once it is turned a quarter", () => {
    const upright = openPdf(composePdf([{ doc: openPdf(makeTiltedPdf(2)), srcIndex: 0, rotation: 90 }]));
    near(detectSkew(upright, 0, 270), -2);
    near(detectSkew(upright, 0, 90), -2);
  });
});

describe("deskew on save", () => {
  it("straightens the page so detection afterwards finds no tilt", () => {
    const src = openPdf(makeTiltedPdf(-3));
    const correction = detectSkew(src, 0)!;
    near(correction, 3);
    const out = openPdf(composePdf([{ doc: src, srcIndex: 0, rotation: 0, skew: correction }]));
    near(detectSkew(out, 0), 0);
  });

  it("works in page space when the source page has /Rotate 90", () => {
    const src = openPdf(makeTiltedPdf(1.5, 90));
    const correction = detectSkew(src, 0)!;
    near(correction, -1.5);
    const out = openPdf(composePdf([{ doc: src, srcIndex: 0, rotation: 0, skew: correction }]));
    near(detectSkew(out, 0), 0);
  });

  it("keeps an existing content array and adds rotation around it", () => {
    const doc = openPdf(makeTiltedPdf(0));
    skewPageContent(doc, 0, 1);
    skewPageContent(doc, 0, 1);
    const contents = doc.findPage(0).get("Contents");
    expect(contents.isArray()).toBe(true);
    expect(contents.length).toBe(5); // q / q / original / Q / Q
    near(detectSkew(doc, 0), -2);
  });

  it("rejects an out-of-range angle", () => {
    const src = openPdf(makePdf(1));
    expect(() => composePdf([{ doc: src, srcIndex: 0, rotation: 0, skew: 40 }])).toThrowError(PdfOpsError);
  });
});

describe("detectContent with skew", () => {
  it("measures the content as it will look after the correction", () => {
    const src = openPdf(makeTiltedPdf(3));
    const crooked = detectContent(src, 0)!;
    const straight = detectContent(src, 0, -3)!;
    expect(straight.height).toBeLessThan(crooked.height - 10); // tilt makes the box taller
    near(straight.x, 72, 6);
  });
});
