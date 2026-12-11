import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import type { EditTextMark } from "../model/marks";
import { fontAsset, newEditTextMark, usedFonts } from "../model/text-edit";
import { makePdf } from "../test/fixtures";
import { makeScanPdf } from "../test/scan-fixtures";
import { composePdf, openPdf } from "./pdf-ops";
import { pageLines } from "./text-edit-ops";
import { pageTextLines } from "./text-ops";

// Node's fs, loaded without the Node type package (tests run in Node).
const fs = (await import(/* @vite-ignore */ ["node", "fs"].join(":"))) as { readFileSync(p: URL): Uint8Array };
const font = (file: string) => new Uint8Array(fs.readFileSync(new URL(`../assets/fonts/${file}`, import.meta.url)));
const FONTS = { [fontAsset("sans")]: font("NanumGothic.otf"), [fontAsset("serif")]: font("NanumMyeongjo.otf") };
const WHITE: [number, number, number] = [1, 1, 1];

const edited = (bytes: Uint8Array, change: (m: EditTextMark) => EditTextMark, assets = FONTS) => {
  const doc = openPdf(bytes);
  const found = pageLines(doc, 0);
  const mark = change(newEditTextMark("e1", found.lines[0], found, WHITE));
  return composePdf([{ doc, srcIndex: 0, rotation: 0, marks: [mark] }], { assets });
};

describe("finding lines", () => {
  it("finds the text of a born-digital page", () => {
    const { lines, scan } = pageLines(openPdf(makePdf(1)), 0);
    expect(scan).toBe(false);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ text: "Page 1", serif: false, size: 24 });
    expect(lines[0].baseline).toBeCloseTo(92, 0);
  });

  it("calls a page with recognized text over a picture a scan", () => {
    const line = { text: "주일 예배", x: 100, y: 200, w: 240, h: 20 };
    const bytes = composePdf([{ doc: openPdf(makeScanPdf("jpeg", 0)), srcIndex: 0, rotation: 0, ocr: [line] }]);
    const found = pageLines(openPdf(bytes), 0);
    expect(found.scan).toBe(true);
    expect(found.lines[0].text).toBe("주일 예배");
  });
});

describe("saving rewritten lines", () => {
  it("replaces the old text with the new one in an embedded, subset font", () => {
    const out = edited(makePdf(1), (m) => ({ ...m, text: "첫 쪽 Page" }));
    const texts = pageTextLines(openPdf(out), 0).map((l) => l.text);
    expect(texts).toEqual(["첫 쪽 Page"]);
    // The whole font is over 2 MB; only the used glyphs stay.
    expect(out.length).toBeLessThan(200_000);
  });

  it("writes the serif font when asked", () => {
    const out = edited(makePdf(1), (m) => ({ ...m, text: "명조 글자", serif: true }));
    const doc = openPdf(out);
    expect(pageLines(doc, 0).lines[0].text).toBe("명조 글자");
    expect(new TextDecoder().decode(out.slice(0, 200_000))).toContain("NanumMyeongjo");
  });

  it("writes a chosen Google font, and no bundled font when it has every letter", () => {
    // Nanum Myeongjo stands in for a downloaded family here.
    const assets = { ...FONTS, [fontAsset("web:Test Font")]: font("NanumMyeongjo.otf") };
    const out = edited(makePdf(1), (m) => ({ ...m, text: "새 글꼴", webFont: "Test Font" }), assets);
    const text = new TextDecoder().decode(out.slice(0, 200_000));
    expect(text).toContain("PfEditW");
    expect(text).not.toContain("PfEditSans");
    expect(pageLines(openPdf(out), 0).lines[0].text).toBe("새 글꼴");
  });

  it("asks for both the Google font and the bundled one when saving", () => {
    const page = { key: "a", docId: 1, srcIndex: 0, rotation: 0 as const, width: 1, height: 1 };
    const mark = { ...newEditTextMark("e", pageLines(openPdf(makePdf(1)), 0).lines[0], { lines: [], scan: false }, WHITE), webFont: "Gaegu" };
    expect([...usedFonts([{ ...page, marks: [mark] }])].sort()).toEqual(["sans", "web:Gaegu"]);
  });

  it("leaves text under an added line in place", () => {
    const out = edited(makePdf(1), (m) => ({ ...m, text: "추가", original: "", addedLine: true }));
    expect(pageTextLines(openPdf(out), 0).map((l) => l.text).join(" ")).toContain("Page 1");
  });

  it("removes the line when the new text is empty", () => {
    const out = edited(makePdf(1), (m) => ({ ...m, text: "" }));
    expect(pageTextLines(openPdf(out), 0)).toEqual([]);
  });

  it("covers the line on a scan and drops its hidden text", () => {
    const line = { text: "주일 예배", x: 100, y: 200, w: 240, h: 20 };
    const scan = composePdf([{ doc: openPdf(makeScanPdf("jpeg", 0)), srcIndex: 0, rotation: 0, ocr: [line] }]);
    const out = edited(scan, (m) => ({ ...m, text: "수요 예배" }));
    expect(pageTextLines(openPdf(out), 0).map((l) => l.text)).toEqual(["수요 예배"]);
  });

  it("fails clearly without the font", () => {
    expect(() => edited(makePdf(1), (m) => ({ ...m, text: "x", keepFont: false }), {})).toThrow(/font/);
  });
});

/** A page with one line of `text` in `font`, embedded with a ToUnicode map and cut down to the used glyphs. */
function embeddedFontPdf(font: mupdf.Font, text: string): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const ref = doc.addFont(font);
  const hex = [...text].map((ch) => font.encodeCharacter(ch.codePointAt(0) ?? 0).toString(16).padStart(4, "0")).join("");
  doc.insertPage(-1, doc.addPage([0, 0, 612, 792], 0, { Font: { F1: ref } }, `BT /F1 20 Tf 72 700 Td <${hex}> Tj ET`));
  doc.subsetFonts();
  const buffer = doc.saveToBuffer("garbage");
  try {
    return buffer.asUint8Array().slice();
  } finally {
    buffer.destroy();
    doc.destroy();
  }
}

const decoded = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("keeping the page's own font (M7-3)", () => {
  it("offers the line's font with the characters it already draws", () => {
    const found = pageLines(openPdf(embeddedFontPdf(new mupdf.Font("Times-Roman"), "Total 2024")), 0);
    const font = found.lines[0].font!;
    expect(font).toMatch(/Times-Roman$/);
    expect([...found.fonts![font]].sort().join("")).toBe(" 024Talot");
    expect(newEditTextMark("e", found.lines[0], found, WHITE).originalFont?.name).toBe(font);
  });

  it("writes the new text in the line's own font when it has every character", () => {
    const out = edited(embeddedFontPdf(new mupdf.Font("Times-Roman"), "Total 2024"), (m) => ({ ...m, text: "Total 4202" }));
    expect(pageTextLines(openPdf(out), 0).map((l) => l.text)).toEqual(["Total 4202"]);
    expect(pageLines(openPdf(out), 0).lines[0].font).toMatch(/Times-Roman$/);
    expect(decoded(out)).not.toContain("NanumGothic");
  });

  it("falls back to the substitute font when a character is missing", () => {
    const out = edited(embeddedFontPdf(new mupdf.Font("Times-Roman"), "Total 2024"), (m) => ({ ...m, text: "Total 2025" }));
    expect(pageTextLines(openPdf(out), 0).map((l) => l.text)).toEqual(["Total 2025"]);
    // Times is a serif font, so the serif substitute stands in for it.
    expect(pageLines(openPdf(out), 0).lines[0].font).toMatch(/NanumMyeongjo$/);
  });

  it("uses the substitute when the person turns the original off", () => {
    const out = edited(embeddedFontPdf(new mupdf.Font("Times-Roman"), "Total 2024"), (m) => ({ ...m, text: "Total", keepFont: false }));
    expect(pageLines(openPdf(out), 0).lines[0].font).toMatch(/NanumMyeongjo$/);
  });

  it("keeps a Korean font for Hangul it already holds", () => {
    const nanum = new mupdf.Font("NanumMyeongjo", FONTS[fontAsset("serif")]);
    const out = edited(embeddedFontPdf(nanum, "합계 금액"), (m) => ({ ...m, text: "금액 합계" }));
    // The font maps its space glyph to U+00A0, as its own text already reads.
    expect(pageTextLines(openPdf(out), 0).map((l) => l.text.replace(/\u00a0/g, " "))).toEqual(["금액 합계"]);
    expect(pageLines(openPdf(out), 0).lines[0].font).toMatch(/NanumMyeongjo$/);
  });

  it("keeps a plain Latin font the reader supplies", () => {
    const out = edited(makePdf(1), (m) => ({ ...m, text: "Page 2" }), {});
    expect(pageTextLines(openPdf(out), 0).map((l) => l.text)).toEqual(["Page 2"]);
    expect(pageLines(openPdf(out), 0).lines[0].font).toBe("Helvetica");
  });
});

describe("rotated pages", () => {
  // Text drawn upright for the reader of a page turned by /Rotate.
  const UPRIGHT: Record<number, string> = { 0: "1 0 0 1 72 700", 90: "0 1 -1 0 100 72", 180: "-1 0 0 -1 540 100", 270: "0 -1 1 0 500 720" };

  it.each([0, 90, 180, 270] as const)("writes the new line where the old one was on a page turned %i°", (rotate) => {
    const doc = new mupdf.PDFDocument();
    const helv = doc.addSimpleFont(new mupdf.Font("Helvetica"));
    doc.insertPage(-1, doc.addPage([0, 0, 612, 792], rotate, { Font: { F1: helv } }, `BT /F1 20 Tf ${UPRIGHT[rotate]} Tm (Old line here) Tj ET`));
    const src = openPdf(doc.saveToBuffer("").asUint8Array().slice());
    const [old] = pageLines(src, 0).lines;
    const mark = { ...newEditTextMark("e", old, { lines: [], scan: false }, WHITE), text: "새 줄 New" };
    const [now] = pageLines(openPdf(composePdf([{ doc: src, srcIndex: 0, rotation: 0, marks: [mark] }], { assets: FONTS })), 0).lines;
    expect(now.text).toBe("새 줄 New");
    expect(now.rect.x).toBeCloseTo(old.rect.x, -1);
    expect(now.baseline).toBeCloseTo(old.baseline, -1);
  });
});

describe("review fixes", () => {
  const helvPage = (contents: string) => {
    const doc = new mupdf.PDFDocument();
    const helv = doc.addSimpleFont(new mupdf.Font("Helvetica"));
    doc.insertPage(-1, doc.addPage([0, 0, 612, 792], 0, { Font: { F1: helv } }, contents));
    return doc.saveToBuffer("").asUint8Array().slice();
  };

  it("keeps the lines above and below when the leading is tight", () => {
    const bytes = helvPage("BT /F1 20 Tf 18 TL 72 700 Td (Qypgj Line one) Tj T* (Hqypgj Line two) Tj T* (Hlkbd Line three) Tj ET");
    const src = openPdf(bytes);
    const middle = pageLines(src, 0).lines[1];
    const out = composePdf([{ doc: src, srcIndex: 0, rotation: 0, marks: [{ ...newEditTextMark("e", middle, { lines: [], scan: false }, WHITE), text: "two" }] }], { assets: FONTS });
    // The new text is drawn after the page's own content, so it reads last.
    expect(pageTextLines(openPdf(out), 0).map((l) => l.text).sort()).toEqual(["Hlkbd Line three", "Qypgj Line one", "two"]);
  });

  it("does not offer text running sideways", () => {
    const bytes = helvPage("BT /F1 20 Tf 0 1 -1 0 300 300 Tm (Sideways text here) Tj ET BT /F1 12 Tf 72 700 Td (Flat) Tj ET");
    expect(pageLines(openPdf(bytes), 0).lines.map((l) => l.text)).toEqual(["Flat"]);
  });

  it("drops the hidden recognized text of a rewritten line", () => {
    const line = { text: "Alice Smith", x: 100, y: 200, w: 240, h: 20 };
    const scan = openPdf(makeScanPdf("jpeg", 0));
    const recognized = { text: line.text, rect: { x: 100, y: 200, width: 240, height: 20 }, baseline: 216, size: 16, serif: false };
    const mark = { ...newEditTextMark("e", recognized, { lines: [], scan: true }, WHITE), text: "" };
    const out = composePdf([{ doc: scan, srcIndex: 0, rotation: 0, ocr: [line], marks: [mark] }], { assets: FONTS });
    expect(pageTextLines(openPdf(out), 0)).toEqual([]);
  });

  it("spells out ligatures and refuses characters the font lacks", () => {
    const ok = edited(makePdf(1), (m) => ({ ...m, text: "ﬁle" }));
    expect(pageTextLines(openPdf(ok), 0)[0].text).toBe("file");
    expect(() => edited(makePdf(1), (m) => ({ ...m, text: "🙂" }))).toThrow(/no glyph/);
  });
});
