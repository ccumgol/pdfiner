// M0-3 risk PoC: replace one line of Korean text in an existing PDF with mupdf.js.
// Usage: node scripts/poc/text-replace.mjs <outDir>
// Steps: build a source PDF whose Korean font is subset (like real-world files),
// then find a line, remove only its text via redaction, and draw new text
// (including glyphs missing from the original subset) with a fallback font.
import * as mupdf from "mupdf";
import fs from "node:fs";
import path from "node:path";

const outDir = process.argv[2];
if (!outDir) {
  console.error("Usage: node scripts/poc/text-replace.mjs <outDir>");
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

const SOURCE_FONT = "/System/Library/Fonts/Supplemental/AppleGothic.ttf";
const FALLBACK_FONT = "/System/Library/Fonts/AppleSDGothicNeo.ttc";
const ORIGINAL_LINE = "안녕하세요 세계";
const NEW_LINE = "반갑습니다, 여러분! 새 글자 뷁";

function hexGlyphs(font, text) {
  // Fonts added with addFont use Identity-H, so each 2-byte code is a glyph id.
  return Array.from(text)
    .map((ch) => {
      const gid = font.encodeCharacter(ch.codePointAt(0));
      if (gid === 0) throw new Error(`Glyph missing for "${ch}" in ${font.getName()}`);
      return gid.toString(16).padStart(4, "0");
    })
    .join("");
}

function buildSource() {
  const doc = new mupdf.PDFDocument();
  const srcFont = new mupdf.Font("AppleGothic", SOURCE_FONT);
  const resources = { Font: { F1: doc.addFont(srcFont) } };
  const contents =
    `BT /F1 24 Tf 72 700 Td <${hexGlyphs(srcFont, ORIGINAL_LINE)}> Tj ET\n` +
    `BT /F1 14 Tf 72 660 Td <${hexGlyphs(srcFont, "이 줄은 그대로 남아야 합니다")}> Tj ET\n`;
  doc.insertPage(-1, doc.addPage([0, 0, 612, 792], 0, resources, contents));
  doc.subsetFonts();
  const bytes = doc.saveToBuffer("garbage,compress").asUint8Array().slice();
  fs.writeFileSync(path.join(outDir, "source.pdf"), bytes);
  return bytes;
}

function findLine(page, needle) {
  const lines = [];
  let current = null;
  page.toStructuredText("preserve-whitespace").walk({
    beginLine(bbox) { current = { bbox, text: "", size: 0, color: [0] }; },
    onChar(c, _origin, _font, size, _quad, color) {
      current.text += c; current.size = size; current.color = color;
    },
    endLine() { lines.push(current); },
  });
  return lines.find((l) => l.text.includes(needle));
}

function replaceLine(bytes) {
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const page = doc.loadPage(0);
  const line = findLine(page, ORIGINAL_LINE);
  if (!line) throw new Error("Original line not found");

  // Remove only the text inside the line's box; keep images and line art.
  const annot = page.createAnnotation("Redact");
  annot.setRect(line.bbox);
  page.applyRedactions(false, mupdf.PDFPage.REDACT_IMAGE_NONE, mupdf.PDFPage.REDACT_LINE_ART_NONE, mupdf.PDFPage.REDACT_TEXT_REMOVE);

  // Draw replacement text with the fallback font at the old baseline.
  const newFont = new mupdf.Font("AppleSDGothicNeo", FALLBACK_FONT, 0);
  const font = doc.addFont(newFont);
  const pageObj = page.getObject();
  const fonts = pageObj.getInheritable("Resources").get("Font");
  fonts.put("FNew", font);
  const [x0, , , y1] = line.bbox;
  const [, , , pageTop] = page.getBounds();
  const baseline = pageTop - y1 + line.size * 0.2; // bbox is top-left origin
  const extra = `BT /FNew ${line.size} Tf ${x0} ${baseline} Td <${hexGlyphs(newFont, NEW_LINE)}> Tj ET\n`;
  const contents = pageObj.get("Contents");
  const oldStream = contents.isArray() ? null : contents.readStream().asString();
  if (oldStream === null) throw new Error("PoC handles a single content stream only");
  contents.writeStream(oldStream + "\n" + extra);

  doc.subsetFonts();
  const out = doc.saveToBuffer("garbage,compress");
  fs.writeFileSync(path.join(outDir, "replaced.pdf"), out.asUint8Array());

  const check = mupdf.Document.openDocument(out.asUint8Array(), "application/pdf").loadPage(0);
  const text = check.toStructuredText().asText();
  const png = check.toPixmap(mupdf.Matrix.scale(1.5, 1.5), mupdf.ColorSpace.DeviceRGB, false).asPNG();
  fs.writeFileSync(path.join(outDir, "replaced.png"), png);
  return { text, size: out.getLength() };
}

const source = buildSource();
const result = replaceLine(source);
console.log("source bytes:", source.length);
console.log("output bytes:", result.size);
console.log("extracted text:\n" + result.text);
console.log("contains new line:", result.text.includes(NEW_LINE));
console.log("old line removed:", !result.text.includes(ORIGINAL_LINE));
console.log("other line kept:", result.text.includes("이 줄은 그대로 남아야 합니다"));
