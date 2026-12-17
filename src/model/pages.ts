// The workspace page list. Pages may come from several source documents
// (merging), and every edit returns a new list (immutable), which makes
// undo/redo a matter of swapping lists.
import { newBookmarkId, withoutBookmarks, type Bookmark } from "./outline";
import { isPageTag, type PageTag } from "./page-tags";
import type { DocId } from "../engine/protocol";
import type { CropRect } from "./crop";
import type { FieldValues } from "../engine/form-ops";
import type { Mark } from "./marks";
import type { OcrLine } from "./ocr";

export type Rotation = 0 | 90 | 180 | 270;

export type PageRef = {
  /** Stable id for React keys and selection; unique within a workspace. */
  readonly key: string;
  readonly docId: DocId;
  /** 0-based page index in the source document. */
  readonly srcIndex: number;
  /** Extra clockwise rotation applied on top of the source page. */
  readonly rotation: Rotation;
  /** Source page size in points (unrotated, uncropped). */
  readonly width: number;
  readonly height: number;
  /** Crop in unrotated page space; undefined means the whole page. */
  readonly crop?: CropRect;
  /** Deskew correction in degrees, clockwise; undefined means none. */
  readonly skew?: number;
  /** Things added on top of the page (unrotated page space); undefined means none. */
  readonly marks?: readonly Mark[];
  /** Form values the user set, by field name (shared by the document's pages). */
  readonly fields?: FieldValues;
  /** Recognized text (unrotated page space), saved as invisible text. */
  readonly ocr?: readonly OcrLine[];
  /** Table of contents entries pointing at this page (see outline.ts). */
  readonly bookmarks?: readonly Bookmark[];
  /** Coloured tags (see page-tags.ts). */
  readonly tags?: readonly PageTag[];
  /** The page in the file has ordinary annotations. */
  readonly annots?: true;
  /** The page in the file has signatures or stamps. */
  readonly signed?: true;
};

let keyCounter = 0;
export const newKey = (): string => `p${++keyCounter}`;

type FoundPage = {
  index: number;
  width: number;
  height: number;
  bookmarks?: readonly { title: string; level: number }[];
  tags?: readonly string[];
  annots?: true;
  signed?: true;
};

export function pagesFromDoc(docId: DocId, pages: readonly FoundPage[]): PageRef[] {
  return pages.map((p) => {
    const page: PageRef = { key: newKey(), docId, srcIndex: p.index, rotation: 0, width: p.width, height: p.height };
    const bookmarks = (p.bookmarks ?? []).map((b) => ({ id: newBookmarkId(), title: b.title, level: b.level }));
    const tags = (p.tags ?? []).filter(isPageTag);
    return { ...page, ...(bookmarks.length > 0 ? { bookmarks } : {}), ...(tags.length > 0 ? { tags } : {}), ...(p.annots ? { annots: true } : {}), ...(p.signed ? { signed: true } : {}) };
  });
}

const inSet = (keys: ReadonlySet<string>) => (p: PageRef) => keys.has(p.key);

export function appendPages(list: readonly PageRef[], added: readonly PageRef[]): PageRef[] {
  return [...list, ...added];
}

/** Puts `added` before the page `beforeKey`, or at the end when it is null or gone. */
export function insertPages(list: readonly PageRef[], added: readonly PageRef[], beforeKey: string | null): PageRef[] {
  const at = beforeKey === null ? -1 : list.findIndex((p) => p.key === beforeKey);
  if (at < 0) return appendPages(list, added);
  return [...list.slice(0, at), ...added, ...list.slice(at)];
}

export function rotatePages(
  list: readonly PageRef[],
  keys: ReadonlySet<string>,
  delta: 90 | -90 | 180,
): PageRef[] {
  return list.map((p) =>
    keys.has(p.key) ? { ...p, rotation: (((p.rotation + delta) % 360) + 360) % 360 as Rotation } : p,
  );
}

export function deletePages(list: readonly PageRef[], keys: ReadonlySet<string>): PageRef[] {
  return list.filter((p) => !keys.has(p.key));
}

/** Inserts a copy of each selected page right after the original. */
export function duplicatePages(list: readonly PageRef[], keys: ReadonlySet<string>): PageRef[] {
  return list.flatMap((p) => (keys.has(p.key) ? [p, { ...withoutBookmarks(p), key: newKey() }] : [p]));
}

/**
 * Moves the selected pages (keeping their relative order) so they land
 * before the page with key `beforeKey`, or at the end when it is null.
 */
export function movePages(
  list: readonly PageRef[],
  keys: ReadonlySet<string>,
  beforeKey: string | null,
): PageRef[] {
  if (beforeKey !== null && keys.has(beforeKey)) return [...list];
  const moving = list.filter(inSet(keys));
  const rest = list.filter((p) => !keys.has(p.key));
  const at = beforeKey === null ? rest.length : rest.findIndex((p) => p.key === beforeKey);
  if (at < 0) return [...list];
  return [...rest.slice(0, at), ...moving, ...rest.slice(at)];
}

/** Page size as displayed, after the crop and the extra rotation. */
export function displaySize(p: PageRef): { width: number; height: number } {
  const { width, height } = p.crop ?? p;
  return p.rotation % 180 === 0 ? { width, height } : { width: height, height: width };
}

/**
 * For drag and drop: the key to insert before so the dragged page lands in
 * the hovered page's slot (after it when moving forward, before it otherwise).
 */
export function insertBeforeKey(order: readonly string[], activeKey: string, overKey: string): string | null {
  const from = order.indexOf(activeKey);
  const to = order.indexOf(overKey);
  if (from < 0 || to < 0) return null;
  return from < to ? (order[to + 1] ?? null) : overKey;
}
