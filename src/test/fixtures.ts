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
