// Recognized text (M10-7): lines found on a page picture, kept in the page
// space (points, top-left origin) like marks, and written into the saved
// PDF as invisible text so it can be searched, selected and copied.

export type OcrLine = {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
};

/** A line as the OCR engine reports it: a share (0..1) of the picture. */
export type PictureLine = OcrLine;

/** Places lines found on a picture of the page box `[x0, y0, x1, y1]`. */
export function linesOnPage(lines: readonly PictureLine[], box: readonly [number, number, number, number]): OcrLine[] {
  const [x0, y0, x1, y1] = box;
  const [w, h] = [x1 - x0, y1 - y0];
  return lines.map((l) => ({ text: l.text, x: x0 + l.x * w, y: y0 + l.y * h, w: l.w * w, h: l.h * h }));
}

/** Sets the recognized text of the pages in `found` (by page key). */
export function setOcr<P extends { readonly key: string; readonly ocr?: readonly OcrLine[] }>(
  pages: readonly P[],
  found: ReadonlyMap<string, readonly OcrLine[]>,
): P[] {
  return pages.map((p) => {
    const lines = found.get(p.key);
    if (!lines) return p;
    return { ...p, ocr: lines.length > 0 ? lines : undefined };
  });
}
