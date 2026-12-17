// What "hide annotations" hides. Ordinary annotations and signatures with
// stamps are shown or hidden apart, so a signed paper can go out without its
// notes. Marks that cover or change the page itself (whiteout, erasers,
// mosaic, rewritten text) always stay: without them the text someone meant
// to cover would show, or print, again. So do text filled into the page and form fields.
import type { Mark, MarkKind } from "./marks";
import type { PageRef } from "./pages";

/** Which of the two groups are drawn (or, for a document, present). */
export type Shown = {
  /** Notes, shapes, text boxes, pictures, Sign Here flags and the like. */
  readonly annots: boolean;
  /** Signatures and stamps. */
  readonly signed: boolean;
};
export type AnnotGroup = keyof Shown;

export const ALL_SHOWN: Shown = { annots: true, signed: true };

const PAGE_EDITS: ReadonlySet<MarkKind> = new Set<MarkKind>(["whiteout", "erase", "paper", "mosaic", "edittext", "field"]);

/** The group a mark is hidden with; null for edits of the page itself. */
export function groupOf(m: Mark): AnnotGroup | null {
  if (PAGE_EDITS.has(m.kind) || (m.kind === "text" && m.filled)) return null;
  return (m.kind === "image" || m.kind === "ink") && m.signed ? "signed" : "annots";
}

/** The marks left when only the `shown` groups are drawn. */
export const shownMarks = (marks: readonly Mark[], shown: Shown): Mark[] =>
  marks.filter((m) => {
    const group = groupOf(m);
    return group === null || shown[group];
  });

/** What the text boxes hidden with the annotations say, so nothing meant for the page is left out unnoticed. */
export const looseTexts = (pages: readonly PageRef[]): string[] =>
  pages.flatMap((p) => (p.marks ?? []).flatMap((m) => (m.kind === "text" && groupOf(m) === "annots" ? [m.text.trim()] : [])));

/** Which groups the pages have, among the marks added here or in the file itself. */
export const groupsIn = (pages: readonly PageRef[]): Shown => ({
  annots: pages.some((p) => p.annots || p.marks?.some((m) => groupOf(m) === "annots")),
  signed: pages.some((p) => p.signed || p.marks?.some((m) => groupOf(m) === "signed")),
});
