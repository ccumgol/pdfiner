// Finding the page's own fonts that a rewritten line can be written in again
// (M7-3), and which code draws each character in them. Fonts with a ToUnicode
// map qualify, and simple fonts that are not embedded (their Latin characters
// any reader draws). A cut-down font can keep a ToUnicode entry for a glyph it
// no longer holds, so each code is drawn once and kept only if it shows ink.
import * as mupdf from "mupdf";
import { latinCodes, parseToUnicode, type FontCodes } from "../model/font-reuse";

export type PageFont = { readonly ref: mupdf.PDFObject; readonly codes: FontCodes };

/** Form XObjects nested deeper than this are not searched for fonts. */
const MAX_FORM_DEPTH = 2;
const SIMPLE = new Set(["Type1", "TrueType", "MMType1"]);
const LATIN_ENCODINGS = new Set(["WinAnsiEncoding", "StandardEncoding"]);
const SYMBOLIC_NAME = /symbol|dingbat/i;
const FONT_FILES = ["FontFile", "FontFile2", "FontFile3"];
/** Fonts mapping more characters than this are not checked or reused (a CJK font holds about 20,000). */
const MAX_CODES = 40_000;
/** Size the glyphs are drawn at for the ink check; any size works. */
const GLYPH_TEST_SIZE = 10;

const nameOf = (o: mupdf.PDFObject) => (o.isName() ? o.asName() : "");

function descriptorOf(font: mupdf.PDFObject): mupdf.PDFObject {
  const descendants = font.get("DescendantFonts");
  return (descendants.isArray() ? descendants.get(0) : font).get("FontDescriptor");
}

const isEmbedded = (font: mupdf.PDFObject) => {
  const desc = descriptorOf(font);
  return desc.isDictionary() && FONT_FILES.some((k) => desc.get(k).isStream());
};

/** Latin codes of a simple font left to the reader, in a plain Latin encoding. */
function readerCodes(font: mupdf.PDFObject): FontCodes | null {
  if (!SIMPLE.has(nameOf(font.get("Subtype"))) || isEmbedded(font)) return null;
  const encoding = font.get("Encoding");
  if (!encoding.isNull() && !LATIN_ENCODINGS.has(nameOf(encoding))) return null;
  return latinCodes();
}

/** Characters whose glyph in `font` has an outline (a space needs none). */
function inkedChars(font: mupdf.PDFObject, codes: FontCodes): Set<string> {
  const tmp = new mupdf.PDFDocument();
  const inked = new Set<string>();
  const device = new mupdf.Device({
    fillText(text: mupdf.Text, ctm: mupdf.Matrix) {
      text.walk({
        showGlyph(f, trm, gid, uni) {
          const one = new mupdf.Text();
          one.showGlyph(f, trm, gid, uni);
          const [x0, y0, x1, y1] = one.getBounds(null as unknown as mupdf.StrokeState, ctm);
          if (x1 > x0 && y1 > y0) inked.add(String.fromCodePoint(uni));
        },
      });
    },
  });
  try {
    const shown = [...codes].map(([, code]) => `<${code}> Tj`).join(" ");
    tmp.insertPage(-1, tmp.addPage([0, 0, 100, 100], 0, { Font: { F: tmp.graftObject(font) } }, `BT /F ${GLYPH_TEST_SIZE} Tf ${shown} ET`));
    tmp.loadPage(0).run(device, mupdf.Matrix.identity);
    device.close();
  } finally {
    tmp.destroy();
  }
  return inked;
}

/** Which code draws each character in `font`, or null when it cannot be reused. */
export function fontCodes(font: mupdf.PDFObject): FontCodes | null {
  if (!font.isDictionary() || nameOf(font.get("Subtype")) === "Type3") return null;
  if (SYMBOLIC_NAME.test(nameOf(font.get("BaseFont")))) return null;
  const toUnicode = font.get("ToUnicode");
  const codes = toUnicode.isStream() ? parseToUnicode(toUnicode.readStream().asString()) : readerCodes(font);
  if (!codes || codes.size === 0 || codes.size > MAX_CODES) return null;
  const inked = inkedChars(font, codes);
  const drawn = new Map([...codes].filter(([ch]) => ch === " " || inked.has(ch)));
  return drawn.size > 0 ? drawn : null;
}

function collect(res: mupdf.PDFObject, out: Map<string, PageFont>, depth: number): void {
  if (!res.isDictionary()) return;
  const fonts = res.get("Font");
  if (fonts.isDictionary()) {
    fonts.forEach((ref) => {
      const name = nameOf(ref.get("BaseFont"));
      if (!name || out.has(name)) return;
      const codes = fontCodes(ref);
      if (codes) out.set(name, { ref, codes });
    });
  }
  const forms = res.get("XObject");
  if (depth >= MAX_FORM_DEPTH || !forms.isDictionary()) return;
  forms.forEach((form) => nameOf(form.get("Subtype")) === "Form" && collect(form.get("Resources"), out, depth + 1));
}

/** Reusable fonts of page `i` (and its forms), by BaseFont name. */
export function pageFonts(doc: mupdf.PDFDocument, i: number): Map<string, PageFont> {
  const out = new Map<string, PageFont>();
  collect(doc.findPage(i).getInheritable("Resources"), out, 0);
  return out;
}
