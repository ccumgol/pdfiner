// Pages with only some of their annotations, for hiding them on screen, in
// print and in copies to send. Form fields always stay, and so do white
// boxes: a whiteout saved as an annotation still hides what is under it
// (see model/annots-shown.ts).
import * as mupdf from "mupdf";
import { groupOf, type AnnotGroup, type Shown } from "../model/annots-shown";
import type { Mark } from "../model/marks";
import { SIGNATURE_COLOR, SIGNATURE_WIDTH_PT } from "../model/signatures";
import { annotsOf, subtypeOf } from "./annots-ops";

/** Colour parts at least this bright count as white. */
const WHITE_MIN = 0.999;
/** Keeps rounding errors from adding a row or column of pixels, as mupdf does. */
const ROUND_SLACK = 0.001;
/** How far saved numbers may be off from what was written. */
const NUMBER_SLACK = 0.01;
/** Private key on the annotations PDFiner writes: tells signatures from drawings and filled-in text from notes. */
const GROUP_KEY = "PDFinerGroup";
const GROUP_NAMES: Readonly<Record<AnnotGroup, string>> = { annots: "Annotation", signed: "Signature" };
/** The key's value on text filled into the page, which always stays. */
const PAGE_CONTENT = "Content";
/** Stamps that only point at the place to sign, by icon name (PDFiner's and Acrobat's). */
const FLAG_ICON = /(SignHere|InitialHere|Witness)$/i;
/** Contents PDFiner gives the magnifier, which is also saved as a stamp. */
const MAGNIFIER = "Magnifier";

function numbersOf(list: mupdf.PDFObject): number[] {
  const out: number[] = [];
  if (list.isArray()) list.forEach((part) => out.push(part.isNumber() ? part.asNumber() : NaN));
  return out;
}

const isWhite = (color: mupdf.PDFObject) => {
  const parts = numbersOf(color);
  return parts.length > 0 && parts.every((n) => n >= WHITE_MIN);
};

/** A box filled with white, as a whiteout is saved. */
const isWhiteBox = (a: mupdf.PDFObject) => subtypeOf(a) === "Square" && isWhite(a.get("IC")) && isWhite(a.get("C"));

const near = (a: number, b: number) => Math.abs(a - b) < NUMBER_SLACK;

/** A signature drawn and saved by PDFiner 1.0, which did not write the group: known by its pen. */
function isOldSignature(a: mupdf.PDFObject): boolean {
  const width = a.get("BS").get("W");
  const color = numbersOf(a.get("C"));
  return width.isNumber() && near(width.asNumber(), SIGNATURE_WIDTH_PT) && color.length === SIGNATURE_COLOR.length && color.every((c, i) => near(c, SIGNATURE_COLOR[i]));
}

/** True for stamps that stand for a signature or approval, also those of other apps. */
function isRealStamp(a: mupdf.PDFObject): boolean {
  const icon = a.get("Name");
  const contents = a.get("Contents");
  return !(icon.isName() && FLAG_ICON.test(icon.asName())) && !(contents.isString() && contents.asString() === MAGNIFIER);
}

/** The group an annotation of a file is hidden with; null for what always stays. */
export function groupOfAnnot(a: mupdf.PDFObject): AnnotGroup | null {
  const type = subtypeOf(a);
  if (type === "Widget") return null;
  const tag = a.get(GROUP_KEY);
  if (tag.isName() && tag.asName() === PAGE_CONTENT) return null;
  if (tag.isName()) return tag.asName() === GROUP_NAMES.signed ? "signed" : "annots";
  if (isWhiteBox(a)) return null;
  if (type === "Stamp") return isRealStamp(a) ? "signed" : "annots";
  return type === "Ink" && isOldSignature(a) ? "signed" : "annots";
}

export function isShown(a: mupdf.PDFObject, shown: Shown): boolean {
  const group = groupOfAnnot(a);
  return group === null || shown[group];
}

/** Writes the group of a mark's annotation where its type alone does not tell. */
export function tagGroup(doc: mupdf.PDFDocument, a: mupdf.PDFAnnotation, m: Mark): void {
  if (m.kind !== "image" && m.kind !== "ink" && m.kind !== "text") return;
  const group = groupOf(m);
  a.getObject().put(GROUP_KEY, doc.newName(group ? GROUP_NAMES[group] : PAGE_CONTENT));
}

/** The groups page `index` of the file has (links and popups draw nothing). */
export function fileGroups(doc: mupdf.PDFDocument, index: number): { annots?: true; signed?: true } {
  const groups = annotsOf(doc, index)
    .filter((a) => !["Link", "Popup"].includes(subtypeOf(a)))
    .map(groupOfAnnot);
  return { ...(groups.includes("annots") ? { annots: true } : {}), ...(groups.includes("signed") ? { signed: true } : {}) };
}

/** Like `page.toPixmap` (RGB on white), with only the `shown` annotations. */
export function pixmapOf(page: mupdf.PDFPage, matrix: mupdf.Matrix, shown: Shown): mupdf.Pixmap {
  const [x0, y0, x1, y1] = mupdf.Rect.transform(page.getBounds(), matrix);
  const box: mupdf.Rect = [
    Math.floor(x0 + ROUND_SLACK), Math.floor(y0 + ROUND_SLACK), Math.ceil(x1 - ROUND_SLACK), Math.ceil(y1 - ROUND_SLACK),
  ];
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, box, false);
  try {
    pixmap.clear(255);
    const device = new mupdf.DrawDevice(mupdf.Matrix.identity, pixmap);
    try {
      page.runPageContents(device, matrix);
      page.getAnnotations().filter((a) => isShown(a.getObject(), shown)).forEach((a) => a.run(device, matrix));
      page.runPageWidgets(device, matrix);
      device.close();
    } finally {
      device.destroy();
    }
    return pixmap;
  } catch (err) {
    pixmap.destroy();
    throw err;
  }
}
