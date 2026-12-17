// Finding text in the document as it is now: what the file's pages say
// (looked up by the engine), recognized text, text boxes and notes added
// here, and form entries. Text that an edit covers, removes or crops away is
// not found. Places are in page space (points, top-left origin).
import { shownMarks, type Shown } from "./annots-shown";
import type { CropRect } from "./crop";
import { fieldsOn, type FieldInfo } from "./forms";
import { markBounds, type Mark, type MarkKind } from "./marks";
import type { OcrLine } from "./ocr";
import type { PageRef } from "./pages";

/** One place where the text was found; more than one area when it runs over lines. */
export type Hit = { readonly pageKey: string; readonly areas: readonly CropRect[] };
type Areas = readonly CropRect[];

/** Marks that hide or replace what is under them. */
const COVERING: ReadonlySet<MarkKind> = new Set<MarkKind>(["whiteout", "paper", "mosaic", "edittext"]);
const DEG = Math.PI / 180;

const centre = (r: CropRect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const holds = (r: CropRect, p: { x: number; y: number }) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

const has = (text: string, query: string) => text.toLowerCase().includes(query.toLowerCase());

/** Moves an area found on the page as scanned to where straightening shows it. */
function straightened(r: CropRect, page: PageRef): CropRect {
  if (!page.skew) return r;
  const [cos, sin] = [Math.cos(page.skew * DEG), Math.sin(page.skew * DEG)];
  const c = centre(r);
  const [dx, dy] = [c.x - page.width / 2, c.y - page.height / 2];
  const at = { x: page.width / 2 + dx * cos - dy * sin, y: page.height / 2 + dx * sin + dy * cos };
  return { ...r, x: at.x - r.width / 2, y: at.y - r.height / 2 };
}

/** Where `query` stands in a recognized line, judged by its share of the letters. */
function inLine(line: OcrLine, query: string): CropRect[] {
  const [text, needle] = [line.text.toLowerCase(), query.toLowerCase()];
  const out: CropRect[] = [];
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) {
    out.push({ x: line.x + (line.w * at) / text.length, y: line.y, width: (line.w * needle.length) / text.length, height: line.h });
  }
  return out;
}

const textOf = (m: Mark): string | null => ("text" in m && typeof m.text === "string" ? m.text : null);

/** Form entries the user changed: their old text is gone from the page. */
const changedFields = (page: PageRef, fields: readonly FieldInfo[]) => fieldsOn(fields, page).filter((f) => page.fields?.[f.name] !== undefined);

/**
 * All places of `query` on `page`, top to bottom. `own` is what the engine
 * found in the file's page; `shown` the annotations now on screen.
 */
export function hitsOn(page: PageRef, query: string, own: readonly Areas[], fields: readonly FieldInfo[], shown: Shown): Hit[] {
  if (query === "") return [];
  const marks = page.marks ?? [];
  const changed = changedFields(page, fields);
  const covers = marks.filter((m) => COVERING.has(m.kind)).map(markBounds);
  const visible = ([first]: Areas) => !page.crop || holds(page.crop, centre(first));
  const uncovered = ([first]: Areas) => !covers.some((r) => holds(r, centre(first)));

  const file = own
    .filter(([first]) => first && !changed.some((f) => holds(f.rect, centre(first))))
    .map((areas) => areas.map((r) => straightened(r, page)));
  const recognized = (page.ocr ?? [])
    .flatMap((line) => inLine(line, query))
    .filter((r) => !file.some((areas) => areas.some((a) => holds(a, centre(r)))))
    .map((r) => [r]);
  const typed = shownMarks(marks, shown).filter((m) => has(textOf(m) ?? "", query)).map((m) => [markBounds(m)]);
  const filled = changed.filter((f) => has(page.fields?.[f.name] ?? "", query)).map((f) => [f.rect]);

  return [...[...file, ...recognized, ...filled].filter(uncovered), ...typed]
    .filter(visible)
    .sort(([a], [b]) => a.y - b.y || a.x - b.x)
    .map((areas) => ({ pageKey: page.key, areas }));
}

/** The first hit on the page in view or after it, else the first of all. */
export function firstHit(hits: readonly Hit[], order: readonly string[], currentKey: string | null): number {
  const from = currentKey === null ? 0 : order.indexOf(currentKey);
  return Math.max(0, hits.findIndex((h) => order.indexOf(h.pageKey) >= from));
}

/** The next (1) or previous (-1) hit, going round at the ends. */
export const stepHit = (index: number, count: number, delta: 1 | -1) => (count === 0 ? 0 : (index + delta + count) % count);
