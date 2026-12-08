import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import { makeAnnotatedPdf } from "../test/fixtures";
import { composePdf, openPdf, type ComposePage } from "./pdf-ops";
import type { Rotation } from "./pdf-ops";

const src = () => openPdf(makeAnnotatedPdf());
const page = (doc: mupdf.PDFDocument, srcIndex: number, rotation: Rotation = 0): ComposePage => ({
  doc,
  srcIndex,
  rotation,
});

const annotsOf = (doc: mupdf.PDFDocument, i: number): mupdf.PDFObject[] => {
  const list: mupdf.PDFObject[] = [];
  const annots = doc.findPage(i).get("Annots");
  if (annots.isArray()) annots.forEach((a) => list.push(a));
  return list;
};
const subtypes = (doc: mupdf.PDFDocument, i: number) =>
  annotsOf(doc, i).map((a) => a.get("Subtype").asName()).sort();
const rectOf = (a: mupdf.PDFObject) => {
  const r = a.get("Rect");
  return [0, 1, 2, 3].map((k) => Math.round(r.get(k).asNumber()));
};
/** Where each link of page `i` goes: a URL, or "page N" (1-based). */
const linkTargets = (doc: mupdf.PDFDocument, i: number) =>
  doc
    .loadPage(i)
    .getLinks()
    .map((l) => (l.isExternal() ? l.getURI() : `page ${doc.resolveLink(l) + 1}`))
    .sort();

describe("carrying existing annotations and links", () => {
  it("keeps notes, popups and shapes, owned by the new page", () => {
    const out = openPdf(composePdf([page(src(), 0)]));
    expect(out.countPages()).toBe(1);
    expect(subtypes(out, 0)).toEqual(["Link", "Popup", "Square", "Text"]);
    const note = annotsOf(out, 0).find((a) => a.get("Subtype").asName() === "Text");
    expect(note?.get("Contents").asString()).toBe("Hello");
    expect(note?.get("P").asIndirect()).toBe(out.findPage(0).asIndirect());
    expect(note?.get("Popup").get("Parent").asIndirect()).toBe(note?.asIndirect());
  });

  it("keeps web links and drops links to pages left out", () => {
    const out = openPdf(composePdf([page(src(), 0)]));
    expect(linkTargets(out, 0)).toEqual(["https://example.com/"]);
  });

  it("points links at the new place of their target page", () => {
    const doc = src();
    const out = openPdf(composePdf([page(doc, 2), page(doc, 1), page(doc, 0)]));
    expect(linkTargets(out, 2)).toEqual(["https://example.com/", "page 1", "page 2"]);
  });

  it("keeps link areas over the same spot after rotating and cropping", () => {
    const doc = src();
    const crop = { x: 36, y: 36, width: 540, height: 720 };
    const out = openPdf(composePdf([{ ...page(doc, 0, 90), crop }]));
    const web = annotsOf(out, 0).find((a) => a.get("A").isDictionary() && a.get("A").get("S").asName() === "URI");
    expect(web && rectOf(web)).toEqual([72, 100, 172, 120]);
  });

  it("gives a page used twice its own copy of each annotation", () => {
    const doc = src();
    const out = openPdf(composePdf([page(doc, 0), page(doc, 0)]));
    const notes = [0, 1].map((i) => annotsOf(out, i).find((a) => a.get("Subtype").asName() === "Text"));
    expect(notes[0]?.asIndirect()).not.toBe(notes[1]?.asIndirect());
    expect(notes[1]?.get("P").asIndirect()).toBe(out.findPage(1).asIndirect());
  });

  it("keeps them next to marks added in PDFiner, also on a deskewed page", () => {
    const note = { id: "n1", kind: "note" as const, at: { x: 300, y: 300 }, text: "New" };
    const out = openPdf(composePdf([{ ...page(src(), 0), skew: 1, marks: [note] }]));
    expect(subtypes(out, 0)).toEqual(["Link", "Popup", "Popup", "Square", "Text", "Text"]);
    expect(linkTargets(out, 0)).toEqual(["https://example.com/"]);
  });

  it("leaves the source document as it was", () => {
    const doc = src();
    composePdf([page(doc, 0)]);
    expect(annotsOf(doc, 0).every((a) => a.get("P").isIndirect())).toBe(true);
    expect(linkTargets(doc, 0)).toEqual(["https://example.com/", "page 2", "page 3"]);
  });
});
