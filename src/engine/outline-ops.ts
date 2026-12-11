// Reads and writes the table of contents (PDF outline) and page tags.
// Bookmarks are read per page (with their nesting level) so the UI can keep
// them with their pages; on saving they are written back as one outline.
import * as mupdf from "mupdf";
import type { OutlineNode } from "../model/outline";

/** Page tags live under this key of the page dictionary. */
const TAGS_KEY = "PfTags";
/** Deeper bookmarks than this are read at this level. */
const MAX_READ_LEVEL = 5;

type Found = { title: string; level: number };

/** The page an outline item points to, or null when it points elsewhere. */
function pageOf(doc: mupdf.PDFDocument, item: { page?: number; uri?: string }): number | null {
  if (typeof item.page === "number" && item.page >= 0) return item.page;
  if (!item.uri) return null;
  try {
    const page = doc.resolveLink(item.uri);
    return page >= 0 ? page : null;
  } catch {
    // A link to another file or the web: not a page of this document.
    return null;
  }
}

/** Bookmarks by page index, in outline order. */
export function readBookmarks(doc: mupdf.PDFDocument): Map<number, Found[]> {
  const byPage = new Map<number, Found[]>();
  let outline: ReturnType<mupdf.PDFDocument["loadOutline"]>;
  try {
    outline = doc.loadOutline();
  } catch (err) {
    console.warn("the table of contents is unreadable", err);
    return byPage;
  }
  const walk = (items: NonNullable<typeof outline>, level: number) => {
    for (const item of items) {
      const page = pageOf(doc, item);
      const title = (item.title ?? "").trim();
      if (page !== null && title) byPage.set(page, [...(byPage.get(page) ?? []), { title, level: Math.min(level, MAX_READ_LEVEL) }]);
      if (item.down) walk(item.down, level + 1);
    }
  };
  walk(outline ?? [], 0);
  return byPage;
}

/** Tag names on page `index`. */
export function readPageTags(doc: mupdf.PDFDocument, index: number): string[] {
  const tags = doc.findPage(index).get(TAGS_KEY);
  if (!tags.isArray()) return [];
  const names: string[] = [];
  tags.forEach((t) => t.isName() && names.push(t.asName()));
  return names;
}

/** Puts `tags` on page `index` of `out` (or takes any away). */
export function writePageTags(out: mupdf.PDFDocument, index: number, tags: readonly string[] = []): void {
  const page = out.findPage(index);
  if (tags.length === 0) {
    page.delete(TAGS_KEY);
    return;
  }
  const list = out.newArray();
  tags.forEach((t) => list.push(out.newName(t)));
  page.put(TAGS_KEY, list);
}

/** Writes `nodes` as the outline of `out`, replacing any it had. */
export function writeOutline(out: mupdf.PDFDocument, nodes: readonly OutlineNode[]): void {
  const root = out.getTrailer().get("Root");
  root.delete("Outlines");
  if (nodes.length === 0) return;
  const outlines = out.addObject(out.newDictionary());
  outlines.put("Type", out.newName("Outlines"));
  const count = writeLevel(out, outlines, nodes);
  outlines.put("Count", count);
  root.put("Outlines", outlines);
}

/** Writes `nodes` under `parent`; returns how many items it holds in all. */
function writeLevel(out: mupdf.PDFDocument, parent: mupdf.PDFObject, nodes: readonly OutlineNode[]): number {
  const items = nodes.map(() => out.addObject(out.newDictionary()));
  let total = 0;
  nodes.forEach((node, k) => {
    const item = items[k];
    item.put("Title", out.newString(node.title));
    item.put("Parent", parent);
    const dest = out.newArray();
    dest.push(out.findPage(node.pageIndex));
    dest.push(out.newName("Fit"));
    item.put("Dest", dest);
    if (k > 0) item.put("Prev", items[k - 1]);
    if (k < items.length - 1) item.put("Next", items[k + 1]);
    if (node.children.length > 0) {
      const inner = writeLevel(out, item, node.children);
      item.put("Count", inner);
      total += inner;
    }
    total += 1;
  });
  parent.put("First", items[0]);
  parent.put("Last", items[items.length - 1]);
  return total;
}
