// Annotations already in source pages (notes, shapes, form widgets, links).
// graftPage leaves a page's /Annots behind, so compose copies them here.
//
// Grafting an annotation copies everything it refers to. /P (the owning
// page) and link destinations name source pages, and through the page tree
// they would drag the whole source along, so they are taken out of the source
// while grafting (detachPages) and links are rebuilt from where they point.
import * as mupdf from "mupdf";

export const subtypeOf = (a: mupdf.PDFObject): string => {
  const s = a.get("Subtype");
  return s.isName() ? s.asName() : "";
};

export function annotsOf(doc: mupdf.PDFDocument, index: number): mupdf.PDFObject[] {
  const list: mupdf.PDFObject[] = [];
  const annots = doc.findPage(index).get("Annots");
  if (annots.isArray()) annots.forEach((a) => a.isDictionary() && list.push(a));
  return list;
}

/** True when page `index` of `doc` has annotations (or links or form fields). */
export const hasAnnotations = (doc: mupdf.PDFDocument, index: number) => annotsOf(doc, index).length > 0;

/** True when the entry is a destination array starting with a page object. */
const namesPage = (dest: mupdf.PDFObject) => dest.isArray() && dest.get(0).isDictionary();

/**
 * Takes /P, and actions or destinations naming a page, out of every
 * annotation and form field of `doc`. Returns the function that puts them back.
 */
export function detachPages(doc: mupdf.PDFDocument): () => void {
  const saved: [mupdf.PDFObject, string, mupdf.PDFObject][] = [];
  const seen = new Set<number>();
  const hide = (obj: mupdf.PDFObject, key: string) => {
    const value = obj.get(key);
    if (value.isNull()) return;
    saved.push([obj, key, value]);
    obj.delete(key);
  };
  const visit = (node: mupdf.PDFObject, isLink: boolean) => {
    const id = node.isIndirect() ? node.asIndirect() : -1;
    if (id >= 0 && seen.has(id)) return;
    if (id >= 0) seen.add(id);
    hide(node, "P");
    if (!isLink && namesPage(node.get("Dest"))) hide(node, "Dest");
    const action = node.get("A");
    if (!isLink && action.isDictionary() && namesPage(action.get("D"))) hide(node, "A");
    const parent = node.get("Parent");
    if (parent.isDictionary()) visit(parent, false);
  };
  for (let i = 0; i < doc.countPages(); i++) {
    annotsOf(doc, i).forEach((a) => visit(a, subtypeOf(a) === "Link"));
  }
  return () => saved.reverse().forEach(([obj, key, value]) => obj.put(key, value));
}

/** A new indirect dictionary with the same entries as `obj`. */
function shallowCopy(out: mupdf.PDFDocument, obj: mupdf.PDFObject): mupdf.PDFObject {
  const copy = out.newDictionary();
  obj.forEach((value, key) => copy.put(key, value));
  return out.addObject(copy);
}

/**
 * Copies the annotations of source page `srcIndex` (except links, see
 * readLinks) onto page `outIndex` of `out`. Must run while the source is
 * detached. Form fields stay shared through the graft map; other
 * annotations get their own copy when the page is used again (`used`).
 * `keep` picks which ones are copied.
 */
export function copyAnnotations(
  out: mupdf.PDFDocument,
  map: mupdf.PDFGraftMap,
  src: mupdf.PDFDocument,
  srcIndex: number,
  outIndex: number,
  used: Set<number>,
  keep: (annot: mupdf.PDFObject) => boolean = () => true,
): void {
  const page = out.findPage(outIndex);
  const copied = out.newArray();
  for (const a of annotsOf(src, srcIndex)) {
    const kind = subtypeOf(a);
    if (kind === "Link" || !keep(a)) continue;
    let g = map.graftObject(a);
    if (kind !== "Widget" && g.isIndirect()) {
      if (used.has(g.asIndirect())) g = shallowCopy(out, g);
      used.add(g.asIndirect());
    }
    g.put("P", page);
    copied.push(g);
  }
  if (copied.length > 0) page.put("Annots", copied);
}

type LinkDest = ReturnType<mupdf.PDFDocument["resolveLinkDestination"]>;

/** A source link waiting to be written once every output page exists. */
export type PendingLink = {
  readonly outIndex: number;
  /** Link area in PDF space (unrotated, as the page boxes are). */
  readonly rect: mupdf.Rect;
  readonly target: { readonly uri: string } | { readonly src: mupdf.PDFDocument; readonly dest: LinkDest };
};

/** The links of source page `srcIndex`, to be written on page `outIndex`. */
export function readLinks(src: mupdf.PDFDocument, srcIndex: number, outIndex: number): PendingLink[] {
  const page = src.loadPage(srcIndex);
  const toPdf = mupdf.Matrix.invert(page.getTransform());
  return page.getLinks().map((link) => ({
    outIndex,
    rect: mupdf.Rect.transform(link.getBounds(), toPdf),
    target: link.isExternal() ? { uri: link.getURI() } : { src, dest: src.resolveLinkDestination(link) },
  }));
}

/** Finds where a source page ended up in the output, if it is there. */
export type OutPageOf = (src: mupdf.PDFDocument, srcIndex: number) => number | undefined;

/**
 * Writes the links on their output pages (after crop and rotation, so the
 * areas are placed through the final page transform). Links to pages left
 * out of this file are dropped.
 */
export function writeLinks(out: mupdf.PDFDocument, links: readonly PendingLink[], outPageOf: OutPageOf): void {
  for (const { outIndex, rect, target } of links) {
    let uri: string;
    if ("uri" in target) {
      uri = target.uri;
    } else {
      const page = outPageOf(target.src, target.dest.page);
      if (page === undefined) continue;
      uri = out.formatLinkURI({ ...target.dest, chapter: 0, page });
    }
    const page = out.loadPage(outIndex);
    page.createLink(mupdf.Rect.transform(rect, page.getTransform()), uri);
  }
}
