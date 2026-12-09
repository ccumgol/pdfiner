// Adding drawing on top of a page's own content stream (not as annotations).
import * as mupdf from "mupdf";

const num = (n: number) => Number(n.toFixed(3)).toString();
export const fmt = num;

/** Applies matrix `m` to point (x, y). */
export const apply = ([a, b, c, d, e, f]: mupdf.Matrix, x: number, y: number): [number, number] => [
  a * x + c * y + e,
  b * x + d * y + f,
];

/** Maps page space (what mupdf shows, top-left origin) to the page's PDF space. */
export const pageToPdf = (doc: mupdf.PDFDocument, i: number) => mupdf.Matrix.invert(doc.loadPage(i).getTransform());

/**
 * Appends `content` after page `i`'s content. The old content is wrapped in
 * q/Q so whatever state it leaves behind does not move the new drawing.
 */
export function appendContent(doc: mupdf.PDFDocument, i: number, content: string): void {
  const pageObj = doc.findPage(i);
  const old = pageObj.get("Contents");
  const contents = doc.newArray();
  contents.push(doc.addStream("q", {}));
  if (old.isArray()) old.forEach((part) => contents.push(part));
  else if (!old.isNull()) contents.push(old);
  contents.push(doc.addStream("Q", {}));
  contents.push(doc.addStream(content, {}));
  pageObj.put("Contents", contents);
}

/** Puts font `ref` in page `i`'s resources under `name`. */
export function putFontResource(doc: mupdf.PDFDocument, i: number, name: string, ref: mupdf.PDFObject): void {
  const pageObj = doc.findPage(i);
  let res = pageObj.get("Resources");
  if (!res.isDictionary()) {
    const inherited = pageObj.getInheritable("Resources");
    res = inherited.isDictionary() ? inherited : doc.newDictionary();
    pageObj.put("Resources", res);
  }
  let fontDict = res.get("Font");
  if (!fontDict.isDictionary()) {
    fontDict = doc.newDictionary();
    res.put("Font", fontDict);
  }
  fontDict.put(name, ref);
}
