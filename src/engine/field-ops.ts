// Writes form fields drawn in PDFiner as real AcroForm fields, which any PDF
// reader can fill in. Each is a widget on its page with a look of its own
// (a thin frame; check and radio buttons also their ticked look).
import * as mupdf from "mupdf";
import { fieldFontSize, fieldNameOf, freeName, type FieldMark } from "../model/field-marks";
import type { Mark } from "../model/marks";

/** Fields added to the output so far. */
export type NewFields = {
  /** Top-level field dictionaries, to be named apart from the file's own. */
  readonly tops: mupdf.PDFObject[];
  /** Radio groups by name: their buttons are kids of one field. */
  readonly radios: Map<string, mupdf.PDFObject>;
};
export const noFields = (): NewFields => ({ tops: [], radios: new Map() });

const FRAME_GREY = 0.45;
const FRAME_WIDTH = 0.75;
/** Circle by four Bézier curves: control distance per radius. */
const ROUND = 0.5523;
const PRINT_FLAG = 4;
const CHECK_STATE = "Yes";
const OFF = "Off";

const isField = (m: Mark): m is FieldMark => m.kind === "field";
const num = (n: number) => Number(n.toFixed(3)).toString();

function circle(cx: number, cy: number, r: number): string {
  const k = r * ROUND;
  const p = (x: number, y: number) => `${num(cx + x)} ${num(cy + y)}`;
  return [
    `${p(r, 0)} m`,
    `${p(r, k)} ${p(k, r)} ${p(0, r)} c`,
    `${p(-k, r)} ${p(-r, k)} ${p(-r, 0)} c`,
    `${p(-r, -k)} ${p(-k, -r)} ${p(0, -r)} c`,
    `${p(k, -r)} ${p(r, -k)} ${p(r, 0)} c h`,
  ].join(" ");
}

/** The frame of a field `w` by `h`, and its tick or dot when `on`. */
function look(m: FieldMark, w: number, h: number, on: boolean): string {
  const half = FRAME_WIDTH / 2;
  const pen = `${FRAME_GREY} G ${FRAME_WIDTH} w`;
  const side = Math.min(w, h);
  if (m.field === "radio") {
    const dot = on ? `0 g ${circle(w / 2, h / 2, side * 0.25)} f` : "";
    return `q ${pen} ${circle(w / 2, h / 2, side / 2 - half)} S ${dot} Q`;
  }
  const at = (x: number, y: number) => `${num(x * w)} ${num(y * h)}`;
  const tick = on ? `0 G ${num(side * 0.12)} w 1 J 1 j ${at(0.22, 0.5)} m ${at(0.42, 0.26)} l ${at(0.79, 0.75)} l S` : "";
  return `q ${pen} ${num(half)} ${num(half)} ${num(w - FRAME_WIDTH)} ${num(h - FRAME_WIDTH)} re S ${tick} Q`;
}

/** The keys that tell what kind of field it is. */
function describeField(doc: mupdf.PDFDocument, o: mupdf.PDFObject, m: FieldMark): void {
  const W = mupdf.PDFWidget;
  const required = m.required ? W.FIELD_IS_REQUIRED : 0;
  if (m.field === "choice") {
    o.put("FT", doc.newName("Ch"));
    o.put("Ff", W.CH_FIELD_IS_COMBO | required);
    const options = doc.newArray();
    (m.options ?? []).forEach((x) => options.push(doc.newString(x)));
    o.put("Opt", options);
    o.put("V", doc.newString(""));
  } else if (m.field === "checkbox" || m.field === "radio") {
    o.put("FT", doc.newName("Btn"));
    o.put("Ff", (m.field === "radio" ? W.BTN_FIELD_IS_RADIO | W.BTN_FIELD_IS_NO_TOGGLE_TO_OFF : 0) | required);
    o.put("V", doc.newName(OFF));
  } else {
    o.put("FT", doc.newName("Tx"));
    o.put("Ff", (m.field === "multiline" ? W.TX_FIELD_IS_MULTILINE : 0) | required);
    o.put("V", doc.newString(""));
  }
}

/** How a reader draws the field again once it is filled in. */
function describeLook(doc: mupdf.PDFDocument, o: mupdf.PDFObject, m: FieldMark, deg: number): void {
  const toggles = m.field === "checkbox" || m.field === "radio";
  o.put("DA", doc.newString(toggles ? "/ZaDb 0 Tf 0 g" : `/Helv ${fieldFontSize(m)} Tf 0 g`));
  const mk = doc.newDictionary();
  const grey = doc.newArray();
  grey.push(FRAME_GREY);
  mk.put("BC", grey);
  if (deg !== 0) mk.put("R", deg);
  // ZapfDingbats: "4" is a tick, "l" a dot.
  if (toggles) mk.put("CA", doc.newString(m.field === "radio" ? "l" : "4"));
  o.put("MK", mk);
  const bs = doc.newDictionary();
  bs.put("W", FRAME_WIDTH);
  bs.put("S", doc.newName("S"));
  o.put("BS", bs);
  o.put("F", PRINT_FLAG);
}

/** The field a radio button belongs to, made with its first button. */
function radioGroup(doc: mupdf.PDFDocument, m: FieldMark, made: NewFields): mupdf.PDFObject {
  const name = fieldNameOf(m);
  const known = made.radios.get(name);
  if (known) return known;
  const group = doc.addObject(doc.newDictionary());
  group.put("T", doc.newString(name));
  describeField(doc, group, m);
  group.put("Kids", doc.newArray());
  made.radios.set(name, group);
  made.tops.push(group);
  return group;
}

function writeField(doc: mupdf.PDFDocument, page: mupdf.PDFPage, m: FieldMark, deg: number, made: NewFields): void {
  const a = page.createAnnotation("Widget");
  const o = a.getObject();
  const { x, y, width, height } = m.rect;
  a.setRect([x, y, x + width, y + height]);
  if (m.field === "radio") {
    const group = radioGroup(doc, m, made);
    o.put("Parent", group);
    group.get("Kids").push(o);
  } else {
    o.put("T", doc.newString(fieldNameOf(m)));
    describeField(doc, o, m);
    made.tops.push(o);
  }
  describeLook(doc, o, m, deg);
  // Drawn upright and turned back, so it reads upright on the turned page.
  const [w, h] = deg % 180 === 0 ? [width, height] : [height, width];
  const draw = (state: string | null, on: boolean) =>
    a.setAppearance(null, state, mupdf.Matrix.rotate(deg), [0, 0, w, h], doc.newDictionary(), look(m, w, h, on));
  if (m.field === "checkbox" || m.field === "radio") {
    draw(m.field === "radio" ? (m.value ?? "1") : CHECK_STATE, true);
    draw(OFF, false);
    o.put("AS", doc.newName(OFF));
  } else {
    draw(null, false);
  }
}

/** Adds the form fields among `marks` to page `index` of `doc`. */
export function writeFields(doc: mupdf.PDFDocument, index: number, marks: readonly Mark[], made: NewFields): void {
  const fields = marks.filter(isField);
  if (fields.length === 0) return;
  const page = doc.loadPage(index);
  const rotate = doc.findPage(index).getInheritable("Rotate");
  const base = rotate.isNumber() ? rotate.asNumber() : 0;
  for (const m of fields) writeField(doc, page, m, (((base + (m.turn ?? 0)) % 360) + 360) % 360, made);
}

/** Renames new fields whose name another field of the file has: one name is one value. */
export function nameApart(doc: mupdf.PDFDocument, all: readonly mupdf.PDFObject[], made: NewFields): void {
  const own = new Set(made.tops.map((o) => o.asIndirect()));
  const nameOf = (o: mupdf.PDFObject) => (o.get("T").isString() ? o.get("T").asString() : "");
  const taken = new Set(all.filter((o) => !own.has(o.asIndirect())).map(nameOf));
  for (const o of made.tops) {
    const name = freeName(nameOf(o), taken);
    if (name !== nameOf(o)) o.put("T", doc.newString(name));
    taken.add(name);
  }
}

/** The fonts the new fields name in their default look. */
export function addFieldFonts(doc: mupdf.PDFDocument, resources: mupdf.PDFObject): void {
  if (!resources.get("Font").isDictionary()) resources.put("Font", doc.newDictionary());
  const fonts = resources.get("Font");
  for (const [key, name] of [["Helv", "Helvetica"], ["ZaDb", "ZapfDingbats"]]) {
    if (fonts.get(key).isNull()) fonts.put(key, doc.addSimpleFont(new mupdf.Font(name)));
  }
}
