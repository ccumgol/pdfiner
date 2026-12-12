// Printing (M1-10): pages are drawn as pictures with all edits and handed to
// the system print dialog. Long documents use a lower resolution so the
// pictures stay within memory.

/** Resolution by document length: sharp text for short ones, lighter for books. */
const STEPS: readonly { maxPages: number; dpi: number }[] = [
  { maxPages: 50, dpi: 200 },
  { maxPages: 200, dpi: 150 },
];
const LONG_DOCUMENT_DPI = 110;

/** The resolution pages are drawn at for printing `pageCount` pages. */
export function printDpi(pageCount: number): number {
  return STEPS.find((s) => pageCount <= s.maxPages)?.dpi ?? LONG_DOCUMENT_DPI;
}
