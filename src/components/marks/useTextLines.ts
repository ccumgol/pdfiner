// The lines of text the shown page carries, for the Edit text tool (M7):
// the source file's own text, plus text recognized here and not saved yet.
import { useEffect, useState } from "react";
import type { OcrLine } from "../../model/ocr";
import type { PageRef } from "../../model/pages";
import type { PageLines, TextLine } from "../../model/text-edit";
import type { Workspace } from "../../state/useWorkspace";

/** Recognized lines sit on the picture: font size and baseline as the text layer writes them. */
const OCR_SIZE_SHARE = 0.8;
const OCR_BASELINE_SHARE = 0.8;

const fromOcr = (l: OcrLine): TextLine => ({
  text: l.text,
  rect: { x: l.x, y: l.y, width: l.w, height: l.h },
  baseline: l.y + l.h * OCR_BASELINE_SHARE,
  size: l.h * OCR_SIZE_SHARE,
  serif: false,
});

export type LinesState = { readonly status: "loading" } | { readonly status: "ready"; readonly lines: PageLines } | { readonly status: "failed"; readonly message: string };

/** Reads the page's lines while `active` (the tool is chosen). */
export function useTextLines(ws: Workspace, page: PageRef, active: boolean): LinesState {
  const [state, setState] = useState<LinesState>({ status: "loading" });
  const { docId, srcIndex, ocr } = page;
  const { engine } = ws;
  useEffect(() => {
    if (!active) return;
    let live = true;
    setState({ status: "loading" });
    engine()
      .call("textLines", { docId, index: srcIndex })
      .then(
        (found) => {
          const recognized = (ocr ?? []).map(fromOcr);
          const lines = { lines: [...found.lines, ...recognized], scan: found.scan || recognized.length > 0 };
          if (live) setState({ status: "ready", lines });
        },
        (err: unknown) => live && setState({ status: "failed", message: err instanceof Error ? err.message : String(err) }),
      );
    return () => {
      live = false;
    };
  }, [engine, docId, srcIndex, ocr, active]);
  return state;
}
