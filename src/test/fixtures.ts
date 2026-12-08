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
