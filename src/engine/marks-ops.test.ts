import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import type { Mark } from "../model/marks";
import { makePdf } from "../test/fixtures";
import { composePdf, openPdf, PdfOpsError } from "./pdf-ops";

const rect = { x: 100, y: 100, width: 200, height: 50 };

function tinyPng(): Uint8Array {
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 4, 4], false);
  pix.clear(200);
  return pix.asPNG();
}

const allKinds: Mark[] = [
  { id: "1", kind: "text", rect, text: "안녕하세요 Hello", size: 14, color: [0, 0, 1] },
  { id: "2", kind: "image", rect, asset: "a1" },
  { id: "3", kind: "whiteout", rect },
  { id: "4", kind: "rect", rect, color: [1, 0, 0], width: 2, fill: null },
  { id: "5", kind: "ellipse", rect, color: [1, 0, 0], width: 2, fill: [1, 1, 0] },
  { id: "6", kind: "line", from: { x: 10, y: 10 }, to: { x: 100, y: 10 }, color: [0, 0, 0], width: 1 },
  { id: "7", kind: "arrow", from: { x: 10, y: 20 }, to: { x: 100, y: 20 }, color: [0, 0, 0], width: 1 },
  { id: "8", kind: "highlight", rect, color: [1, 1, 0] },
  { id: "9", kind: "note", at: { x: 300, y: 300 }, text: "메모" },
  { id: "10", kind: "ink", strokes: [[{ x: 0, y: 0 }, { x: 50, y: 50 }]], color: [0, 0.5, 0], width: 3 },
  { id: "11", kind: "signhere", rect: { x: 400, y: 600, width: 120, height: 30 } },
];

const annotTypes = (bytes: Uint8Array) =>
  openPdf(bytes).loadPage(0).getAnnotations().map((a) => a.getType());

function composeWith(marks: Mark[], extra: { crop?: typeof rect; flatten?: boolean } = {}) {
  const doc = openPdf(makePdf(1));
  return composePdf([{ doc, srcIndex: 0, rotation: 0, marks, crop: extra.crop }], { assets: { a1: tinyPng() }, flatten: extra.flatten });
}

describe("writing marks on save", () => {
  it("turns each mark into a standard annotation", () => {
    expect(annotTypes(composeWith(allKinds))).toEqual([
      "FreeText", "Stamp", "Square", "Square", "Circle", "Line", "Line", "Highlight", "Text", "Ink", "Stamp",
    ]);
  });

  it("keeps the text and an arrow head", () => {
    const annots = openPdf(composeWith(allKinds)).loadPage(0).getAnnotations();
    expect(annots[0].getContents()).toBe("안녕하세요 Hello");
    expect(annots[6].getLineEndingStyles().end).toBe("OpenArrow");
  });

  it("places marks in source page space even when the page is cropped", () => {
    const text = allKinds[0];
    const out = openPdf(composeWith([text], { crop: { x: 50, y: 50, width: 400, height: 400 } }));
    const [x0, y0] = out.loadPage(0).getAnnotations()[0].getRect();
    // The crop moved the page origin by (50, 50).
    expect(x0).toBeCloseTo(50, 0);
    expect(y0).toBeCloseTo(50, 0);
  });

  it("bakes marks into the page when flattening", () => {
    expect(annotTypes(composeWith(allKinds, { flatten: true }))).toEqual([]);
  });

  it("erases the text under a whiteout when flattening, and keeps it otherwise", () => {
    const whiteout: Mark[] = [{ id: "w", kind: "whiteout", rect: { x: 40, y: 50, width: 200, height: 60 } }];
    const text = (flatten: boolean) => openPdf(composeWith(whiteout, { flatten })).loadPage(0).toStructuredText("preserve-whitespace").asText();
    expect(text(false)).toContain("Page 1");
    expect(text(true)).not.toContain("Page 1");
  });

  it("fails clearly when a picture is missing", () => {
    const doc = openPdf(makePdf(1));
    const marks: Mark[] = [{ id: "x", kind: "image", rect, asset: "gone" }];
    expect(() => composePdf([{ doc, srcIndex: 0, rotation: 0, marks }])).toThrowError(PdfOpsError);
  });
});

describe("Sign Here flags", () => {
  const flag: Mark = { id: "s", kind: "signhere", rect: { x: 100, y: 100, width: 120, height: 30 } };
  /** RGB of the rendered page at a point in page space. */
  const pixelAt = (bytes: Uint8Array, x: number, y: number) => {
    const pix = openPdf(bytes).loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
    const i = (Math.round(y) * pix.getWidth() + Math.round(x)) * 3;
    return [...pix.getPixels().slice(i, i + 3)];
  };

  it("is a stamp named SignHere that says Sign Here", () => {
    const annot = openPdf(composeWith([flag])).loadPage(0).getAnnotations()[0];
    expect(annot.getType()).toBe("Stamp");
    expect(annot.getObject().get("Name").asName()).toBe("SignHere");
    expect(annot.getContents()).toBe("Sign Here");
  });

  it("is drawn yellow with its tip on the right", () => {
    const bytes = composeWith([flag]);
    expect(pixelAt(bytes, 105, 103)[2]).toBeLessThan(100); // yellow: little blue
    expect(pixelAt(bytes, 218, 103)).toEqual([255, 255, 255]); // cut corner by the tip
  });

  it("reads upright on a page turned a quarter", () => {
    const doc = openPdf(makePdf(1));
    const turned: Mark = { id: "t", kind: "signhere", rect: { x: 100, y: 100, width: 30, height: 120 }, turn: 90 };
    const bytes = composePdf([{ doc, srcIndex: 0, rotation: 90, marks: [turned] }]);
    // Page point (px, py) shows at (792 - py, px), so the flag shows at 572..692 x 100..130.
    const pixels = openPdf(bytes).loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
    const shown = (x: number, y: number) => {
      const i = (y * pixels.getWidth() + x) * 3;
      return [...pixels.getPixels().slice(i, i + 3)];
    };
    // Page 612x792 turned: page point (px, py) shows at (792 - py, px).
    expect(shown(575, 103)[2]).toBeLessThan(100); // left end: yellow body
    expect(shown(689, 103)).toEqual([255, 255, 255]); // top-right corner, cut by the tip
  });
});

describe("marks on turned pages", () => {
  function blankPdf(): Uint8Array {
    const doc = new mupdf.PDFDocument();
    doc.insertPage(-1, doc.addPage([0, 0, 612, 792], 0, {}, ""));
    return doc.saveToBuffer("").asUint8Array().slice();
  }

  /** Width and height of the dark ink as the saved page is shown. */
  function inkBox(bytes: Uint8Array) {
    const pix = openPdf(bytes).loadPage(0).toPixmap(mupdf.Matrix.scale(0.5, 0.5), mupdf.ColorSpace.DeviceGray, false, true);
    const [w, h, s, stride] = [pix.getWidth(), pix.getHeight(), pix.getPixels(), pix.getStride()];
    let [x0, y0, x1, y1] = [w, h, -1, -1];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (s[y * stride + x] < 128) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      }
    }
    return { w: x1 - x0, h: y1 - y0 };
  }

  it("keeps text reading left to right when the page is turned", () => {
    for (const r of [0, 90, 180, 270] as const) {
      const rect = r % 180 ? { x: 100, y: 100, width: 40, height: 300 } : { x: 100, y: 100, width: 300, height: 40 };
      const marks: Mark[] = [{ id: "t", kind: "text", rect, text: "Hello world", size: 20, color: [0, 0, 0], turn: r }];
      const bytes = composePdf([{ doc: openPdf(blankPdf()), srcIndex: 0, rotation: r, marks }]);
      const box = inkBox(bytes);
      expect(box.w, `rotation ${r}`).toBeGreaterThan(box.h * 2);
    }
  });
});

describe("text box look", () => {
  const box = { x: 100, y: 100, width: 200, height: 120 };
  const text = (extra: Partial<Extract<Mark, { kind: "text" }>>): Mark => ({ id: "t", kind: "text", rect: box, text: "Hello", size: 12, color: [0, 0, 0], ...extra });
  const annots = (marks: Mark[]) => openPdf(composeWith(marks)).loadPage(0).getAnnotations();

  it("keeps a plain box as one clear FreeText filling the box", () => {
    const [a, ...rest] = annots([text({})]);
    expect(rest).toHaveLength(0);
    expect(a.getType()).toBe("FreeText");
    expect(a.getQuadding()).toBe(0);
    expect(a.getColor()).toEqual([]);
  });

  it("gives a box without margin its background as the FreeText's own colour", () => {
    const [a, ...rest] = annots([text({ fill: [1, 1, 0], align: "right" })]);
    expect(rest).toHaveLength(0);
    expect(a.getColor()).toEqual([1, 1, 0]);
    expect(a.getQuadding()).toBe(2);
  });

  it("puts the background under a box with a margin and keeps the text inside the margin", () => {
    const [bg, a] = annots([text({ fill: [0, 0, 1], padding: 10, align: "center" })]);
    expect(bg.getType()).toBe("Square");
    expect(bg.getInteriorColor()).toEqual([0, 0, 1]);
    expect(a.getType()).toBe("FreeText");
    expect(a.getQuadding()).toBe(1);
    const [x0, , x1] = a.getRect();
    expect(x0).toBeCloseTo(110, 0);
    expect(x1).toBeCloseTo(290, 0);
  });

  it("moves the text down for middle and bottom", () => {
    const top = (valign: "middle" | "bottom") => annots([text({ valign })])[0].getRect()[1];
    const middle = top("middle");
    const bottom = top("bottom");
    expect(middle).toBeGreaterThan(box.y + 30);
    expect(bottom).toBeGreaterThan(middle + 30);
    expect(bottom).toBeLessThan(box.y + box.height);
  });
});
