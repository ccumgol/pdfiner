// Coloured tags on pages ("check this", "send to …"), to find pages again
// in the side panel. They are kept in the saved PDF (page key /PfTags), so
// they come back when the file is opened in PDFiner again.
import type { PageRef } from "./pages";

export const PAGE_TAGS = ["red", "orange", "yellow", "green", "blue", "purple"] as const;
export type PageTag = (typeof PAGE_TAGS)[number];

export const TAG_COLORS: Readonly<Record<PageTag, string>> = {
  red: "#ff3b30", orange: "#ff9500", yellow: "#ffcc00", green: "#34c759", blue: "#007aff", purple: "#af52de",
};

export const isPageTag = (v: unknown): v is PageTag => PAGE_TAGS.some((t) => t === v);

const withTags = (p: PageRef, tags: readonly PageTag[]): PageRef => {
  const { tags: _old, ...rest } = p;
  const sorted = PAGE_TAGS.filter((t) => tags.includes(t));
  return sorted.length > 0 ? { ...rest, tags: sorted } : rest;
};

/** True when every page in `keys` has `tag`. */
export const allTagged = (pages: readonly PageRef[], keys: ReadonlySet<string>, tag: PageTag) => {
  const targets = pages.filter((p) => keys.has(p.key));
  return targets.length > 0 && targets.every((p) => p.tags?.includes(tag));
};

/** Takes `tag` off the pages in `keys` when all have it, else puts it on all of them. */
export function toggleTag(pages: readonly PageRef[], keys: ReadonlySet<string>, tag: PageTag): PageRef[] {
  const off = allTagged(pages, keys, tag);
  return pages.map((p) => {
    if (!keys.has(p.key)) return p;
    const tags = p.tags ?? [];
    return withTags(p, off ? tags.filter((t) => t !== tag) : [...tags, tag]);
  });
}

/** The pages with `tag`, with their place in the document. */
export const pagesTagged = (pages: readonly PageRef[], tag: PageTag) =>
  pages.flatMap((p, index) => (p.tags?.includes(tag) ? [{ page: p, index }] : []));
