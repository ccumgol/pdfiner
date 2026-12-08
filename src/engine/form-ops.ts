// Form fields (AcroForm): reading them for the fill screen, carrying them
// into composed files, and writing the values the user typed. XFA forms
// (Adobe LiveCycle) are not supported; they are only detected.
import * as mupdf from "mupdf";
import type { PageRect } from "./pdf-ops";

export type FieldKind = "text" | "checkbox" | "radio" | "choice" | "other";

export type FieldInfo = {
  /** 0-based page index in the source document. */
  readonly page: number;
  readonly name: string;
  readonly kind: FieldKind;
  /** Widget rectangle in page space (points, top-left origin, unrotated). */
  readonly rect: PageRect;
  /** Text, chosen option, or a checkbox/radio state ("Off" when not set). */
  readonly value: string;
  readonly options: readonly string[];
  /** The state a checkbox or radio button has when it is on. */
  readonly onState?: string;
  readonly readOnly: boolean;
  readonly multiline: boolean;
  /** Longest text allowed; 0 means no limit. */
  readonly maxLen: number;
};

/** Field values by full field name, as the user set them. */
export type FieldValues = Readonly<Record<string, string>>;

const KINDS: Record<string, FieldKind> = {
  text: "text",
  checkbox: "checkbox",
  radiobutton: "radio",
  combobox: "choice",
  listbox: "choice",
};

const acroForm = (doc: mupdf.PDFDocument) => doc.getTrailer().get("Root").get("AcroForm");

/** True when the document carries an XFA form, which PDFiner cannot show or fill. */
export function hasXfa(doc: mupdf.PDFDocument): boolean {
  const form = acroForm(doc);
  return form.isDictionary() && !form.get("XFA").isNull();
}

/** The "on" appearance state of a checkbox or radio widget. */
function onStateOf(widget: mupdf.PDFWidget): string | undefined {
  let found: string | undefined;
  const ap = widget.getObject().get("AP");
  if (!ap.isDictionary()) return undefined;
  const normal = ap.get("N");
  if (!normal.isDictionary()) return undefined;
  normal.forEach((_v, key) => {
    if (typeof key === "string" && key !== "Off") found ??= key;
  });
  return found;
}

function fieldInfo(page: number, w: mupdf.PDFWidget): FieldInfo {
  const kind = KINDS[w.getFieldType()] ?? "other";
  const [x0, y0, x1, y1] = w.getRect();
  const toggles = kind === "checkbox" || kind === "radio";
  return {
    page,
    name: w.getName(),
    kind,
    rect: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
    value: w.getValue(),
    options: kind === "choice" ? w.getOptions() : [],
    ...(toggles ? { onState: onStateOf(w) } : {}),
    readOnly: w.isReadOnly(),
    multiline: kind === "text" && w.isMultiline(),
    maxLen: kind === "text" ? w.getMaxLen() : 0,
  };
}

/** Every widget of every page, in page order. */
export function readFields(doc: mupdf.PDFDocument): FieldInfo[] {
  const fields: FieldInfo[] = [];
  for (let i = 0; i < doc.countPages(); i++) {
    for (const w of doc.loadPage(i).getWidgets()) fields.push(fieldInfo(i, w));
  }
  return fields;
}

const topField = (o: mupdf.PDFObject): mupdf.PDFObject => {
  let field = o;
  while (field.get("Parent").isDictionary()) field = field.get("Parent");
  return field;
};

/**
 * Removes /P (the owning page) from every node of the given field trees and
 * returns a function putting them back. Grafting a widget would otherwise
 * copy its source page, and through the page tree, the whole document.
 */
function hidePageLinks(widgets: readonly mupdf.PDFObject[]): () => void {
  const removed: [mupdf.PDFObject, mupdf.PDFObject][] = [];
  const seen = new Set<number>();
  const visit = (node: mupdf.PDFObject) => {
    const id = node.isIndirect() ? node.asIndirect() : -1;
    if (id >= 0 && seen.has(id)) return;
    if (id >= 0) seen.add(id);
    const page = node.get("P");
    if (!page.isNull()) {
      removed.push([node, page]);
      node.delete("P");
    }
    const kids = node.get("Kids");
    if (kids.isArray()) kids.forEach((kid) => visit(kid));
  };
  widgets.forEach((w) => visit(topField(w)));
  return () => removed.forEach(([node, page]) => node.put("P", page));
}

/**
 * Copies the form widgets of source page `srcIndex` onto page `outIndex` of
 * `out` (graftPage leaves them behind). Fields shared between pages of one
 * source stay shared because they go through the same graft map.
 */
export function copyWidgets(
  out: mupdf.PDFDocument,
  map: mupdf.PDFGraftMap,
  src: mupdf.PDFDocument,
  srcIndex: number,
  outIndex: number,
): void {
  const annots = src.findPage(srcIndex).get("Annots");
  const widgets: mupdf.PDFObject[] = [];
  if (annots.isArray()) {
    annots.forEach((a) => {
      if (a.get("Subtype").isName() && a.get("Subtype").asName() === "Widget") widgets.push(a);
    });
  }
  if (widgets.length === 0) return;
  const restore = hidePageLinks(widgets);
  try {
    const page = out.findPage(outIndex);
    const copied = out.newArray();
    for (const w of widgets) {
      const g = map.graftObject(w);
      g.put("P", page);
      copied.push(g);
    }
    page.put("Annots", copied);
  } finally {
    restore();
  }
}

/** Top-level fields of all widgets now on the pages of `out`, each once. */
function topFields(out: mupdf.PDFDocument): mupdf.PDFObject[] {
  const tops = new Map<number, mupdf.PDFObject>();
  for (let i = 0; i < out.countPages(); i++) {
    const annots = out.findPage(i).get("Annots");
    if (!annots.isArray()) continue;
    annots.forEach((a) => {
      if (!a.get("Subtype").isName() || a.get("Subtype").asName() !== "Widget") return;
      const top = topField(a);
      if (top.isIndirect()) tops.set(top.asIndirect(), top);
    });
  }
  return [...tops.values()];
}

/** Adds the source's form fonts (/DR /Font) that `into` does not have yet. */
function mergeFonts(out: mupdf.PDFDocument, into: mupdf.PDFObject, map: mupdf.PDFGraftMap, srcForm: mupdf.PDFObject): void {
  const resources = srcForm.get("DR");
  const fonts = resources.isDictionary() ? resources.get("Font") : null;
  if (!fonts?.isDictionary()) return;
  let target = into.get("Font");
  if (!target.isDictionary()) {
    target = out.newDictionary();
    into.put("Font", target);
  }
  const have = target;
  fonts.forEach((font, key) => {
    if (typeof key === "string" && have.get(key).isNull()) have.put(key, map.graftObject(font));
  });
}

/**
 * Gives `out` an /AcroForm listing the fields its pages carry, with the
 * default appearance and fonts of the sources (needed to draw typed text).
 * XFA is left out: the composed file is a plain AcroForm.
 */
export function finishForm(out: mupdf.PDFDocument, maps: ReadonlyMap<mupdf.PDFDocument, mupdf.PDFGraftMap>): void {
  const tops = topFields(out);
  if (tops.length === 0) return;
  const form = out.newDictionary();
  const fields = out.newArray();
  tops.forEach((f) => fields.push(f));
  form.put("Fields", fields);
  const resources = out.newDictionary();
  maps.forEach((map, src) => {
    const srcForm = acroForm(src);
    if (!srcForm.isDictionary()) return;
    const da = srcForm.get("DA");
    if (form.get("DA").isNull() && da.isString()) form.put("DA", da.asString());
    mergeFonts(out, resources, map, srcForm);
  });
  form.put("DR", resources);
  out.getTrailer().get("Root").put("AcroForm", out.addObject(form));
}

/** Turns a checkbox or radio widget on or off as `want` says. */
function setToggle(w: mupdf.PDFWidget, want: string): void {
  const on = onStateOf(w);
  const isOn = w.getValue() === on;
  if ((want === on && !isOn) || (want === "Off" && isOn)) w.toggle();
}

/** Writes `values` into the widgets of page `index` that carry those field names. */
export function fillFields(out: mupdf.PDFDocument, index: number, values: FieldValues): void {
  for (const w of out.loadPage(index).getWidgets()) {
    const name = w.getName();
    if (!Object.hasOwn(values, name) || w.isReadOnly()) continue;
    const value = values[name];
    const kind = KINDS[w.getFieldType()];
    if (kind === "text") w.setTextValue(value);
    else if (kind === "choice") w.setChoiceValue(value);
    else if (kind === "checkbox" || kind === "radio") setToggle(w, value);
    else continue;
    w.update();
  }
}
