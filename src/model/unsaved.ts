// Whether a document has changes that are in no file yet. Page lists are
// never changed in place, so a page that was edited is another object; going
// back with Undo brings the saved ones back.
import type { PageRef } from "./pages";

/** True when both lists hold the same pages, unchanged and in the same order. */
export const samePages = (a: readonly PageRef[], b: readonly PageRef[]) =>
  a.length === b.length && a.every((p, i) => p === b[i]);

/** An empty document has nothing to lose, also after its pages were deleted. */
export const isUnsaved = (pages: readonly PageRef[], saved: readonly PageRef[]) => pages.length > 0 && !samePages(pages, saved);
