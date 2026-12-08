// Builds small PDFs in memory for tests, so no binary fixtures are checked in.
import * as mupdf from "mupdf";

export const LETTER: [number, number, number, number] = [0, 0, 612, 792];

/** A PDF with `count` Letter pages, each saying "Page N". */
export function makePdf(count: number): Uint8Array {
  const doc = new mupdf.PDFDocument();
  const font = doc.addSimpleFont(new mupdf.Font("Helvetica"));
  for (let i = 0; i < count; i++) {
    const contents = `BT /F1 24 Tf 72 700 Td (Page ${i + 1}) Tj ET`;
    doc.insertPage(-1, doc.addPage(LETTER, 0, { Font: { F1: font } }, contents));
  }
  const buffer = doc.saveToBuffer("");
  try {
    return buffer.asUint8Array().slice();
  } finally {
    buffer.destroy();
    doc.destroy();
  }
}

/**
 * A page of text-like lines tilted `deg` degrees clockwise on screen, like
 * a slightly crooked scan. `rotate` sets the page's /Rotate.
 */
export function makeTiltedPdf(deg: number, rotate: 0 | 90 = 0): Uint8Array {
  const [cx, cy] = [306, 396];
  // PDF space has y up, so a clockwise turn on screen is a negative angle here.
  const m = mupdf.Matrix.concat(
    mupdf.Matrix.concat(mupdf.Matrix.translate(-cx, -cy), mupdf.Matrix.rotate(-deg)),
    mupdf.Matrix.translate(cx, cy),
  );
  const lines: string[] = [];
  for (let y = 120; y < 680; y += 12) lines.push(`72 ${y} 468 3 re f`);
  const contents = `q ${m.join(" ")} cm 0.2 g\n${lines.join("\n")}\nQ`;
  const doc = new mupdf.PDFDocument();
  doc.insertPage(-1, doc.addPage(LETTER, rotate, {}, contents));
  const buffer = doc.saveToBuffer("");
  try {
    return buffer.asUint8Array().slice();
  } finally {
    buffer.destroy();
    doc.destroy();
  }
}

/** Writes a hand-made PDF text through mupdf so tests get a clean xref. */
function cleanPdf(text: string): Uint8Array {
  const doc = mupdf.Document.openDocument(new TextEncoder().encode(text), "application/pdf").asPDF();
  if (!doc) throw new Error("fixture is not a PDF");
  const buffer = doc.saveToBuffer("");
  try {
    return buffer.asUint8Array().slice();
  } finally {
    buffer.destroy();
    doc.destroy();
  }
}

/**
 * Three Letter pages. Page 1 carries a sticky note "Hello" with its popup,
 * a square, a web link (example.com), a link to page 2 (/Dest) and a link
 * to page 3 (/A GoTo). Pages 2 and 3 are empty.
 */
export function makeAnnotatedPdf(): Uint8Array {
  return cleanPdf(`%PDF-1.7
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[3 0 R 4 0 R 5 0 R]/Count 3/MediaBox[0 0 612 792]>> endobj
3 0 obj <</Type/Page/Parent 2 0 R/Annots[10 0 R 11 0 R 12 0 R 13 0 R 14 0 R 15 0 R]>> endobj
4 0 obj <</Type/Page/Parent 2 0 R>> endobj
5 0 obj <</Type/Page/Parent 2 0 R>> endobj
10 0 obj <</Type/Annot/Subtype/Text/Rect[50 700 70 720]/Contents(Hello)/P 3 0 R/Popup 11 0 R>> endobj
11 0 obj <</Type/Annot/Subtype/Popup/Rect[80 600 280 700]/Parent 10 0 R/P 3 0 R>> endobj
12 0 obj <</Type/Annot/Subtype/Square/Rect[100 400 200 500]/C[1 0 0]/P 3 0 R>> endobj
13 0 obj <</Type/Annot/Subtype/Link/Rect[72 100 172 120]/A<</S/URI/URI(https://example.com/)>>/P 3 0 R>> endobj
14 0 obj <</Type/Annot/Subtype/Link/Rect[72 140 172 160]/Dest[4 0 R/Fit]/P 3 0 R>> endobj
15 0 obj <</Type/Annot/Subtype/Link/Rect[72 180 172 200]/A<</S/GoTo/D[5 0 R/XYZ 0 792 0]>>/P 3 0 R>> endobj
trailer <</Root 1 0 R/Size 16>>
%%EOF`);
}

/**
 * A one-page form: text "name" (Kim), checkbox "agree" (on state Yes),
 * radio group "color" (red / blue), combo box "size" (S, M, L; M chosen).
 * `xfa` adds an (empty) XFA packet like Adobe LiveCycle forms have.
 */
export function makeFormPdf(xfa = false): Uint8Array {
  const xfaEntry = xfa ? "/XFA 12 0 R" : "";
  const text = `%PDF-1.7
1 0 obj <</Type/Catalog/Pages 2 0 R/AcroForm <</Fields[4 0 R 5 0 R 6 0 R 9 0 R]/DA(/Helv 0 Tf 0 g)/DR<</Font<</Helv 10 0 R>>>>${xfaEntry}>> >> endobj
2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj
3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Annots[4 0 R 5 0 R 7 0 R 8 0 R 9 0 R]>> endobj
4 0 obj <</Type/Annot/Subtype/Widget/FT/Tx/T(name)/V(Kim)/Rect[100 700 300 720]/P 3 0 R/DA(/Helv 12 Tf 0 g)>> endobj
5 0 obj <</Type/Annot/Subtype/Widget/FT/Btn/T(agree)/V/Off/AS/Off/Rect[100 650 115 665]/P 3 0 R/AP<</N<</Yes 11 0 R/Off 11 0 R>>>>>> endobj
6 0 obj <</FT/Btn/Ff 49152/T(color)/V/Off/Kids[7 0 R 8 0 R]>> endobj
7 0 obj <</Type/Annot/Subtype/Widget/Parent 6 0 R/AS/Off/Rect[100 600 115 615]/P 3 0 R/AP<</N<</red 11 0 R/Off 11 0 R>>>>>> endobj
8 0 obj <</Type/Annot/Subtype/Widget/Parent 6 0 R/AS/Off/Rect[130 600 145 615]/P 3 0 R/AP<</N<</blue 11 0 R/Off 11 0 R>>>>>> endobj
9 0 obj <</Type/Annot/Subtype/Widget/FT/Ch/Ff 131072/T(size)/V(M)/Opt[(S)(M)(L)]/Rect[100 550 200 570]/P 3 0 R/DA(/Helv 12 Tf 0 g)>> endobj
10 0 obj <</Type/Font/Subtype/Type1/BaseFont/Helvetica>> endobj
11 0 obj <</Type/XObject/Subtype/Form/BBox[0 0 15 15]/Length 0>> stream
endstream endobj
12 0 obj <</Length 0>> stream
endstream endobj
trailer <</Root 1 0 R/Size 13>>
%%EOF`;
  return cleanPdf(text);
}
