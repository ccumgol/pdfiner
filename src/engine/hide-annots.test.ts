import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import type { Shown } from "../model/annots-shown";
import type { Mark } from "../model/marks";
import { inkMarkFor } from "../model/signatures";
import { makeAnnotatedPdf, makeFormPdf, makePdf } from "../test/fixtures";
import { groupOfAnnot } from "./hide-annots";
import { composePdf, getPageInfos, openPdf, renderPage } from "./pdf-ops";

const COVERED = { x: 60, y: 60, width: 200, height: 60 };
const whiteout: Mark = { id: "w", kind: "whiteout", rect: COVERED };
const box: Mark = { id: "b", kind: "rect", rect: { x: 300, y: 300, width: 100, height: 100 }, color: [1, 0, 0], width: 2, fill: [1, 0, 0] };

const signature: Mark = inkMarkFor({ id: "x", kind: "ink", strokes: [[{ x: 0, y: 0 }, { x: 1, y: 1 }]], aspect: 2 }, { x: 100, y: 400, width: 80, height: 40 });
const picture: Mark = { id: "i", kind: "image", rect: { x: 300, y: 500, width: 60, height: 60 }, asset: "pic" };
const stamp: Mark = { ...picture, id: "s", rect: { x: 100, y: 500, width: 60, height: 60 }, signed: true };
const flag: Mark = { id: "f", kind: "signhere", rect: { x: 200, y: 400, width: 70, height: 24 } };

/** A plain black picture. */
function blackPng(): Uint8Array {
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 8, 8], false);
  pix.clear(0);
  return pix.asPNG();
}
const assets = { pic: blackPng() };
const NONE: Shown = { annots: false, signed: false };
const ONLY_SIGNED: Shown = { annots: false, signed: true };

type Options = { shown?: Shown; flatten?: boolean; final?: boolean; password?: string };
const composeBytes = (bytes: Uint8Array, marks: Mark[], options: Options = {}) =>
  composePdf([{ doc: openPdf(bytes), srcIndex: 0, rotation: 0, marks }], { assets, ...options });
const compose = (bytes: Uint8Array, marks: Mark[], options: Options = {}) =>
  openPdf(composeBytes(bytes, marks, options));
const types = (doc: mupdf.PDFDocument) => doc.loadPage(0).getAnnotations().map((a) => a.getType());

/** Pixels of a 1:1 render that are not white, inside `area` (page space). */
function inked(doc: mupdf.PDFDocument, annots: boolean | Shown, area = { x: 0, y: 0, width: 612, height: 792 }): number {
  const pix = new mupdf.Image(renderPage(doc, 0, 1, 0, typeof annots === "boolean" ? { annots, signed: annots } : annots).png).toPixmap();
  const [n, stride, data] = [pix.getNumberOfComponents(), pix.getStride(), pix.getPixels()];
  let count = 0;
  for (let y = area.y; y < area.y + area.height; y++) {
    for (let x = area.x; x < area.x + area.width; x++) {
      const at = y * stride + x * n;
      if (data[at] < 250 || data[at + 1] < 250 || data[at + 2] < 250) count++;
    }
  }
  return count;
}

describe("drawing a page without its annotations", () => {
  it("leaves out shapes saved in the file and keeps the page the same size", () => {
    const doc = compose(makePdf(1), [box]);
    const plain = openPdf(makePdf(1));
    expect(inked(doc, true)).toBeGreaterThan(inked(plain, true));
    expect(inked(doc, false)).toBe(inked(plain, true));
    const [shown, hidden] = [true, false].map((a) => renderPage(doc, 0, 1.37, 90, { annots: a, signed: a }));
    expect([hidden.width, hidden.height]).toEqual([shown.width, shown.height]);
  });

  it("never uncovers what a saved whiteout hides", () => {
    const doc = compose(makePdf(1), [whiteout, box]);
    expect(inked(openPdf(makePdf(1)), true, COVERED)).toBeGreaterThan(0);
    expect(inked(doc, false, COVERED)).toBe(0);
  });

  it("keeps form fields", () => {
    const doc = openPdf(makeFormPdf());
    expect(inked(doc, false)).toBe(inked(doc, true));
    expect(inked(doc, false)).toBeGreaterThan(0);
  });
});

describe("composing without annotations", () => {
  it("drops annotations, from the file and new ones, but keeps whiteouts", () => {
    expect(types(compose(makeAnnotatedPdf(), [whiteout, box]))).toContain("Text");
    expect(types(compose(makeAnnotatedPdf(), [whiteout, box], { shown: NONE }))).toEqual(["Square"]);
  });

  it("does not bake dropped annotations into the page", () => {
    const out = compose(makeAnnotatedPdf(), [box], { shown: NONE, flatten: true });
    expect(inked(out, true)).toBe(0);
  });

  it("keeps the form fields and their values", () => {
    const out = compose(makeFormPdf(), [], { shown: NONE });
    expect(out.loadPage(0).getWidgets()).toHaveLength(5);
  });
});

describe("page infos", () => {
  it("tell which pages of the file carry annotations that can be hidden", () => {
    expect(getPageInfos(openPdf(makeAnnotatedPdf())).map((p) => p.annots)).toEqual([true, undefined, undefined]);
    expect(getPageInfos(openPdf(makeFormPdf()))[0].annots).toBeUndefined();
    expect(getPageInfos(compose(makePdf(1), [whiteout]))[0].annots).toBeUndefined();
  });
});

describe("signatures and stamps", () => {
  const marks = [signature, stamp, picture, flag, box];

  it("stay when the notes, pictures and Sign Here flags of a saved file are hidden", () => {
    const doc = compose(makePdf(1), marks);
    const signedOnly = compose(makePdf(1), [signature, stamp]);
    expect(inked(doc, ONLY_SIGNED)).toBe(inked(signedOnly, true));
    expect(inked(signedOnly, ONLY_SIGNED)).toBeGreaterThan(inked(signedOnly, false));
  });

  it("can be left out on their own", () => {
    const doc = compose(makePdf(1), marks, { shown: { annots: true, signed: false } });
    expect(types(doc).sort()).toEqual(["Square", "Stamp", "Stamp"]);
    expect(types(compose(makePdf(1), marks, { shown: ONLY_SIGNED })).sort()).toEqual(["Ink", "Stamp"]);
  });

  it("are still told apart after the file is saved twice", () => {
    const twice = compose(composeBytes(makePdf(1), marks), []);
    expect(getPageInfos(twice)[0]).toMatchObject({ annots: true, signed: true });
    expect(getPageInfos(compose(makePdf(1), [stamp]))[0]).toMatchObject({ signed: true });
    expect(getPageInfos(compose(makePdf(1), [stamp]))[0].annots).toBeUndefined();
    expect(getPageInfos(compose(makePdf(1), [picture, flag]))[0].signed).toBeUndefined();
  });

  it("are found in files without the group: other apps' stamps and signatures from PDFiner 1.0", () => {
    const doc = compose(makePdf(1), [signature, stamp, flag]);
    doc.loadPage(0).getAnnotations().forEach((a) => a.getObject().delete("PDFinerGroup"));
    expect(doc.loadPage(0).getAnnotations().map((a) => groupOfAnnot(a.getObject()))).toEqual(["signed", "signed", "annots"]);
  });
});

describe("a copy to send out", () => {
  const FINAL = { shown: ONLY_SIGNED, final: true };

  it("makes the signature part of the page and drops the notes", () => {
    const out = compose(makePdf(1), [signature, stamp, box, flag], FINAL);
    expect(types(out)).toEqual([]);
    expect(inked(out, true)).toBe(inked(compose(makePdf(1), [signature, stamp]), true));
  });

  it("leaves nothing of the dropped notes in the file", () => {
    const note: Mark = { id: "n", kind: "note", at: { x: 10, y: 10 }, text: "SECRETNOTE", color: [1, 1, 0] } as Mark;
    const raw = (options: Options) => new TextDecoder("latin1").decode(openPdf(composeBytes(composeBytes(makePdf(1), [note]), [signature], options)).saveToBuffer("decompress,decrypt").asUint8Array());
    expect(raw({})).toContain("SECRETNOTE");
    expect(raw(FINAL)).not.toContain("SECRETNOTE");
  });

  it("turns form fields into page content", () => {
    const form = openPdf(makeFormPdf());
    const out = compose(makeFormPdf(), [], FINAL);
    expect(out.loadPage(0).getWidgets()).toHaveLength(0);
    expect(inked(out, true)).toBeGreaterThan(0);
    expect(form.loadPage(0).getWidgets().length).toBeGreaterThan(0);
  });

  it("opens without a password, prints, but may not be changed", () => {
    const out = compose(makePdf(1), [signature], FINAL);
    expect((["print", "print-hq", "copy", "accessibility"] as const).map((p) => out.hasPermission(p))).toEqual([true, true, true, true]);
    expect((["edit", "annotate", "form", "assemble"] as const).map((p) => out.hasPermission(p))).toEqual([false, false, false, false]);
  });

  it("keeps the document's password, which does not unlock changes", () => {
    const bytes = composeBytes(makePdf(1), [signature], { ...FINAL, password: "open me" });
    expect(() => openPdf(bytes)).toThrow();
    expect(openPdf(bytes, "open me").hasPermission("edit")).toBe(false);
  });
});

describe("text filled into the page", () => {
  const look = { fill: [1, 1, 1] as const, padding: 4 };
  const remark: Mark = { id: "t", kind: "text", rect: { x: 300, y: 600, width: 200, height: 40 }, text: "Check this", size: 14, color: [1, 0, 0], ...look };
  const name: Mark = { ...remark, id: "n", text: "Hong Gildong", filled: true };
  const textOf = (doc: mupdf.PDFDocument) => doc.loadPage(0).toStructuredText("").asText();

  it("stays with its background when annotations are hidden, also after saving and opening again", () => {
    const saved = composeBytes(makePdf(1), [name, remark]);
    expect(openPdf(saved).loadPage(0).getAnnotations().map((a) => groupOfAnnot(a.getObject()))).toEqual([null, null, "annots", "annots"]);
    const again = compose(saved, [], { shown: NONE });
    expect(again.loadPage(0).getAnnotations().map((a) => a.getContents())).toEqual(["", "Hong Gildong"]);
  });

  it("is in a copy to send that leaves the annotations out", () => {
    const text = textOf(compose(makePdf(1), [name, remark], { shown: ONLY_SIGNED, final: true }));
    expect(text).toContain("Hong Gildong");
    expect(text).not.toContain("Check this");
  });
});
