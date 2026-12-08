// The eraser: white brush strokes painted into the page content (not an
// annotation), so they cannot be removed later. On a plain scan the page is
// then re-saved as one picture, so the rubbed-out pixels are really gone.
import type * as mupdf from "mupdf";
import type { EraseMark, Mark } from "../model/marks";
import { appendContent, apply, fmt as num, pageToPdf } from "./page-content";

export const isErase = (m: Mark): m is EraseMark => m.kind === "erase";

/** Content stream painting the strokes white, in PDF space. */
function strokesContent(marks: readonly EraseMark[], toPdf: mupdf.Matrix): string {
  const ops = ["q 1 G 1 J 1 j"];
  for (const m of marks) {
    ops.push(`${num(m.width)} w`);
    for (const stroke of m.strokes) {
      if (stroke.length === 0) continue;
      const pts = stroke.map((p) => apply(toPdf, p.x, p.y));
      // A single press paints a dot: a zero-length line with round caps.
      const path = pts.length === 1 ? [pts[0], pts[0]] : pts;
      ops.push(path.map(([x, y], k) => `${num(x)} ${num(y)} ${k === 0 ? "m" : "l"}`).join(" ") + " S");
    }
  }
  ops.push("Q");
  return ops.join("\n");
}

/** Paints the eraser strokes (page space) on top of page `i`'s content. */
export function paintErased(doc: mupdf.PDFDocument, i: number, marks: readonly EraseMark[]): void {
  if (marks.length === 0) return;
  appendContent(doc, i, strokesContent(marks, pageToPdf(doc, i)));
}
