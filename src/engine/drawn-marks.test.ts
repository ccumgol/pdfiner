import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import type { Mark } from "../model/marks";
import { makePdf } from "../test/fixtures";
import { composePdf, openPdf } from "./pdf-ops";

const red: [number, number, number] = [1, 0, 0];

function save(marks: Mark[], rotate = 0) {
  const doc = openPdf(makePdf(1));
  if (rotate) doc.findPage(0).put("Rotate", rotate);
  return openPdf(composePdf([{ doc, srcIndex: 0, rotation: 0, marks }]));
}

/** RGB of the page pixel at page point (x, y), rendered with annotations. */
function pixelAt(doc: mupdf.PDFDocument, x: number, y: number): number[] {
  const pix = doc.loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
  const i = Math.round(y) * pix.getStride() + Math.round(x) * 3;
  const px = pix.getPixels();
  return [px[i], px[i + 1], px[i + 2]];
}

const isRed = (c: number[]) => c[0] > 200 && c[1] < 80 && c[2] < 80;
const isWhite = (c: number[]) => c.every((v) => v > 240);

describe("annotations with their own look", () => {
  it("writes each new kind as a standard annotation type", () => {
    const marks: Mark[] = [
      { id: "1", kind: "rect", rect: { x: 50, y: 50, width: 100, height: 60 }, color: red, width: 2, fill: null, radius: 8 },
      { id: "2", kind: "bigarrow", from: { x: 50, y: 200 }, to: { x: 250, y: 200 }, color: red, width: 4 },
      { id: "3", kind: "elbow", from: { x: 50, y: 300 }, to: { x: 200, y: 400 }, color: red, width: 2 },
      { id: "4", kind: "badge", rect: { x: 300, y: 50, width: 24, height: 24 }, number: 3, color: red },
      { id: "5", kind: "callout", rect: { x: 300, y: 200, width: 150, height: 40 }, anchor: { x: 280, y: 300 }, text: "여기", size: 12, color: red },
      { id: "6", kind: "ink", strokes: [[{ x: 60, y: 500 }, { x: 200, y: 520 }]], color: red, width: 3, pen: "marker" },
      { id: "7", kind: "spotlight", rect: { x: 100, y: 600, width: 100, height: 60 }, round: true },
      { id: "8", kind: "magnifier", rect: { x: 400, y: 600, width: 80, height: 80 }, zoom: 2, color: red, width: 2 },
    ];
    const types = save(marks).loadPage(0).getAnnotations().map((a) => a.getType());
    expect(types).toEqual(["Square", "Polygon", "PolyLine", "Circle", "FreeText", "Ink", "Square", "Stamp"]);
  });

  it("draws a badge where it is, on unturned and turned pages", () => {
    for (const rotate of [0, 90]) {
      const doc = save([{ id: "b", kind: "badge", rect: { x: 100, y: 100, width: 40, height: 40 }, number: 1, color: red }], rotate);
      // Near the rim (left of centre) is the red disc; outside is white paper.
      expect(isRed(pixelAt(doc, 106, 120))).toBe(true);
      expect(isWhite(pixelAt(doc, 95, 120))).toBe(true);
    }
  });

  it("dims the page outside the spotlight but not inside", () => {
    const doc = save([{ id: "s", kind: "spotlight", rect: { x: 100, y: 100, width: 100, height: 100 }, round: false }]);
    expect(isWhite(pixelAt(doc, 150, 150))).toBe(true);
    expect(pixelAt(doc, 50, 50)[0]).toBeLessThan(200);
  });
});

describe("baked areas", () => {
  it("fills the content eraser with its colour and removes the text under it", () => {
    const src = openPdf(makePdf(1));
    const before = src.loadPage(0).toStructuredText("preserve-whitespace").asText();
    expect(before.length).toBeGreaterThan(0);
    const doc = save([{ id: "p", kind: "paper", rect: { x: 0, y: 0, width: 612, height: 792 }, color: [0.9, 0.85, 0.7] }]);
    expect(doc.loadPage(0).toStructuredText("preserve-whitespace").asText().trim()).toBe("");
    const [r, g, b] = pixelAt(doc, 300, 400);
    expect([r, g, b].map((v) => Math.round(v / 255 * 100) / 100)).toEqual([0.9, 0.85, 0.7]);
    expect(doc.loadPage(0).getAnnotations()).toHaveLength(0);
  });

  it("bakes a mosaic into the page and removes the text under it", () => {
    const doc = save([{ id: "m", kind: "mosaic", rect: { x: 0, y: 0, width: 612, height: 792 }, effect: "pixelate", strength: 10 }]);
    expect(doc.loadPage(0).toStructuredText("preserve-whitespace").asText().trim()).toBe("");
    expect(doc.loadPage(0).getAnnotations()).toHaveLength(0);
  });
});
