// The table of contents (PDF bookmarks). Each bookmark belongs to the page it
// points to, so it moves, duplicates and goes away with that page, and its
// changes undo like any page edit. The outline is the pages' bookmarks in
// page order; `level` gives the nesting (0 is the top).
import type { PageRef } from "./pages";

export type Bookmark = { readonly id: string; readonly title: string; readonly level: number };
/** A bookmark as listed in the contents, with where it points. */
export type OutlineEntry = Bookmark & { readonly pageKey: string; readonly pageIndex: number };
/** A bookmark with the ones nested under it, for writing the file. */
export type OutlineNode = { readonly title: string; readonly pageIndex: number; readonly children: readonly OutlineNode[] };

export const MAX_LEVEL = 5;
export const MAX_TITLE = 300;

let idCounter = 0;
export const newBookmarkId = (): string => `b${++idCounter}`;

/** Levels that nest properly: the first is 0 and each is at most one deeper than the one before. */
function nested<T extends { level: number }>(items: readonly T[]): T[] {
  let previous = -1;
  return items.map((item) => {
    const level = Math.max(0, Math.min(item.level, previous + 1, MAX_LEVEL));
    previous = level;
    return level === item.level ? item : { ...item, level };
  });
}

/** All bookmarks in page order (a page's own in the order it keeps them). */
export function outlineOf(pages: readonly PageRef[]): OutlineEntry[] {
  return nested(pages.flatMap((p, pageIndex) => (p.bookmarks ?? []).map((b) => ({ ...b, pageKey: p.key, pageIndex }))));
}

/** The outline as a tree, for writing into the file. */
export function outlineTree(entries: readonly { title: string; level: number; pageIndex: number }[]): OutlineNode[] {
  type Open = { title: string; pageIndex: number; children: Open[] };
  const roots: Open[] = [];
  const stack: Open[] = [];
  for (const e of nested(entries)) {
    const node: Open = { title: e.title, pageIndex: e.pageIndex, children: [] };
    stack.length = e.level;
    (e.level === 0 ? roots : stack[e.level - 1].children).push(node);
    stack.push(node);
  }
  return roots;
}

const cleanTitle = (title: string) => title.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE);

const onPages = (pages: readonly PageRef[], change: (p: PageRef) => PageRef): PageRef[] => pages.map(change);

const withBookmarks = (p: PageRef, list: readonly Bookmark[]): PageRef => {
  const { bookmarks: _old, ...rest } = p;
  return list.length > 0 ? { ...rest, bookmarks: list } : rest;
};

/** Adds a bookmark to page `key`, after its own; an empty title is not added. */
export function addBookmark(pages: readonly PageRef[], key: string, title: string, level = 0): PageRef[] {
  const name = cleanTitle(title);
  if (!name) return [...pages];
  const mark: Bookmark = { id: newBookmarkId(), title: name, level };
  return onPages(pages, (p) => (p.key === key ? withBookmarks(p, [...(p.bookmarks ?? []), mark]) : p));
}

/** Changes bookmark `id` (an empty title leaves it as it was). */
export function updateBookmark(pages: readonly PageRef[], id: string, change: { title?: string; level?: number }): PageRef[] {
  return onPages(pages, (p) => {
    if (!p.bookmarks?.some((b) => b.id === id)) return p;
    return withBookmarks(p, p.bookmarks.map((b) => {
      if (b.id !== id) return b;
      const title = change.title === undefined ? b.title : cleanTitle(change.title) || b.title;
      const level = change.level === undefined ? b.level : Math.max(0, Math.min(change.level, MAX_LEVEL));
      return { ...b, title, level };
    }));
  });
}

export function removeBookmark(pages: readonly PageRef[], id: string): PageRef[] {
  return onPages(pages, (p) => (p.bookmarks?.some((b) => b.id === id) ? withBookmarks(p, p.bookmarks.filter((b) => b.id !== id)) : p));
}

/** A page copy gets no bookmarks: the contents keep pointing at the original. */
export const withoutBookmarks = (p: PageRef): PageRef => withBookmarks(p, []);
