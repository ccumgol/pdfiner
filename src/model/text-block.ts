// Rewriting several lines at once (M7): the lines between two pressed lines
// open in one box, one row per line. When typing ends, row k goes back onto
// line k; rows beyond the last line go below it at the same spacing, and
// lines left without a row are emptied (their text removed).
import type { CropRect } from "./crop";
import type { EditTextMark, Mark, Rgb } from "./marks";
import { newEditTextMark, sameArea, type PageLines, type TextLine } from "./text-edit";

/** Spacing of a single line when there is no second line to measure from, in line heights. */
const SINGLE_LINE_STEP = 1.2;

/** The lines from `a` to `b` (either order), top to bottom. */
export function linesBetween(lines: readonly TextLine[], a: TextLine, b: TextLine): TextLine[] {
  const [from, to] = [lines.indexOf(a), lines.indexOf(b)].sort((x, y) => x - y);
  if (from < 0) return [];
  return [...lines.slice(from, to + 1)].sort((x, y) => x.baseline - y.baseline);
}

/** The edit already made on `line`, if any. */
const editOn = (marks: readonly Mark[], line: TextLine) =>
  marks.find((m): m is EditTextMark => m.kind === "edittext" && sameArea(m.rect, line.rect));

/** The block's text as it stands: each line's edit, or the line itself. */
export function blockText(lines: readonly TextLine[], marks: readonly Mark[]): string {
  return lines.map((l) => editOn(marks, l)?.text ?? l.text).join("\n");
}

/** Distance between baselines (the block's own spacing, or a guess for one line). */
export function lineStep(lines: readonly TextLine[]): number {
  const first = lines[0];
  const last = lines[lines.length - 1];
  return lines.length > 1 ? (last.baseline - first.baseline) / (lines.length - 1) : first.rect.height * SINGLE_LINE_STEP;
}

/** The area the block covers. */
export function blockArea(lines: readonly TextLine[]): CropRect {
  const x = Math.min(...lines.map((l) => l.rect.x));
  const y = Math.min(...lines.map((l) => l.rect.y));
  const right = Math.max(...lines.map((l) => l.rect.x + l.rect.width));
  const bottom = Math.max(...lines.map((l) => l.rect.y + l.rect.height));
  return { x, y, width: right - x, height: bottom - y };
}

/** An empty line `k` steps below the block's last line, for rows that run past it. */
function lineBelow(lines: readonly TextLine[], k: number): TextLine {
  const last = lines[lines.length - 1];
  const shift = lineStep(lines) * k;
  const area = blockArea(lines);
  return { ...last, text: "", baseline: last.baseline + shift, rect: { ...last.rect, x: area.x, width: area.width, y: last.rect.y + shift } };
}

type BlockInput = {
  lines: readonly TextLine[];
  text: string;
  found: PageLines;
  paper: Rgb;
  newId: () => string;
};

/** The page's marks after the block's rows are put back onto its lines. */
export function applyBlock(marks: readonly Mark[], { lines, text, found, paper, newId }: BlockInput): Mark[] {
  if (lines.length === 0) return [...marks];
  const rows = text.split("\n");
  const targets = rows.length > lines.length ? [...lines, ...rows.slice(lines.length).map((_, k) => lineBelow(lines, k + 1))] : lines;
  let out = [...marks];
  targets.forEach((line, k) => {
    const row = rows[k] ?? "";
    const old = editOn(out, line);
    if (old) {
      out = out.map((m) => (m === old ? { ...old, text: row } : m));
      return;
    }
    // An untouched line keeps no edit; a new line below with nothing typed adds nothing.
    if (row === line.text) return;
    const mark = { ...newEditTextMark(newId(), line, found, paper), text: row };
    out = [...out, line.text === "" ? { ...mark, original: "", cover: false, addedLine: true } : mark];
  });
  return out;
}
