import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import { makeFormPdf, makePdf } from "../test/fixtures";
import { hasXfa, readFields } from "./form-ops";
import { composePdf, openPdf, PdfOpsError } from "./pdf-ops";

const values = (bytes: Uint8Array, password?: string) =>
  Object.fromEntries(readFields(openPdf(bytes, password)).map((f) => [f.name, f.value]));

describe("reading form fields", () => {
  it("lists every widget with its kind, place and value", () => {
    const fields = readFields(openPdf(makeFormPdf()));
    expect(fields.map((f) => [f.name, f.kind, f.value])).toEqual([
      ["name", "text", "Kim"],
      ["agree", "checkbox", "Off"],
      ["color", "radio", "Off"],
      ["color", "radio", "Off"],
      ["size", "choice", "M"],
    ]);
    expect(fields[0].rect).toEqual({ x: 100, y: 72, width: 200, height: 20 });
    expect(fields.map((f) => f.onState)).toEqual([undefined, "Yes", "red", "blue", undefined]);
    expect(fields[4].options).toEqual(["S", "M", "L"]);
  });

  it("notices XFA forms", () => {
    expect(hasXfa(openPdf(makeFormPdf(true)))).toBe(true);
    expect(hasXfa(openPdf(makeFormPdf()))).toBe(false);
    expect(hasXfa(openPdf(makePdf(1)))).toBe(false);
  });
});

describe("forms in composed files", () => {
  it("keeps the fields working after saving", () => {
    const out = composePdf([{ doc: openPdf(makeFormPdf()), srcIndex: 0, rotation: 0 }]);
    expect(values(out)).toEqual({ name: "Kim", agree: "Off", color: "Off", size: "M" });
  });

  it("writes the values the user set", () => {
    const fields = { name: "이기현 Lee", agree: "Yes", color: "blue", size: "L" };
    const out = composePdf([{ doc: openPdf(makeFormPdf()), srcIndex: 0, rotation: 0, fields }]);
    expect(values(out)).toEqual(fields);
  });

  it("leaves the open source document as it was", () => {
    const src = openPdf(makeFormPdf());
    composePdf([{ doc: src, srcIndex: 0, rotation: 0, fields: { name: "Lee", color: "red" } }]);
    expect(readFields(src).map((f) => f.value)).toEqual(["Kim", "Off", "Off", "Off", "M"]);
  });

  it("does not drag the whole source along with a widget", () => {
    const src = openPdf(makeFormPdf());
    const out = openPdf(composePdf([{ doc: src, srcIndex: 0, rotation: 0 }]));
    expect(out.countPages()).toBe(1);
    // The source still knows its pages (links were put back).
    expect(src.findPage(0).get("Annots").get(0).get("P").isNull()).toBe(false);
  });

  it("keeps fields of two merged forms", () => {
    const a = openPdf(makeFormPdf());
    const b = openPdf(makePdf(1));
    const out = composePdf([{ doc: b, srcIndex: 0, rotation: 0 }, { doc: a, srcIndex: 0, rotation: 0, fields: { name: "Park" } }]);
    const doc = openPdf(out);
    expect(doc.loadPage(1).getWidgets().map((w) => w.getValue())[0]).toBe("Park");
  });
});

describe("passwords", () => {
  const locked = () => composePdf([{ doc: openPdf(makePdf(1)), srcIndex: 0, rotation: 0 }], { password: "s3cret 비번" });

  it("saves a file that needs the password to open", () => {
    const bytes = locked();
    expect(() => openPdf(bytes)).toThrowError(expect.objectContaining({ code: "needs-password" }));
    expect(() => openPdf(bytes, "nope")).toThrowError(expect.objectContaining({ code: "wrong-password" }));
    expect(openPdf(bytes, "s3cret 비번").countPages()).toBe(1);
  });

  it("refuses passwords the save options cannot carry", () => {
    const doc = openPdf(makePdf(1));
    expect(() => composePdf([{ doc, srcIndex: 0, rotation: 0 }], { password: "a,b" })).toThrowError(PdfOpsError);
    expect(() => composePdf([{ doc, srcIndex: 0, rotation: 0 }], { password: "" })).toThrowError(PdfOpsError);
  });

  it("opens an encrypted file with the right password and saves it unlocked when asked", () => {
    const doc = openPdf(locked(), "s3cret 비번");
    const plain = composePdf([{ doc, srcIndex: 0, rotation: 0 }]);
    expect(mupdf.Document.openDocument(plain, "application/pdf").needsPassword()).toBe(false);
  });
});
