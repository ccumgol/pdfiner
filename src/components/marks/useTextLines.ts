// The lines of text the shown page carries, for the Edit text tool (M7):
// the source file's own text, plus text recognized here and not saved yet.
import { useEffect, useState } from "react";
import type { PageRef } from "../../model/pages";
import { withRecognized, type PageLines } from "../../model/text-edit";
import type { Workspace } from "../../state/useWorkspace";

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
          if (live) setState({ status: "ready", lines: withRecognized(found, ocr) });
        },
        (err: unknown) => live && setState({ status: "failed", message: err instanceof Error ? err.message : String(err) }),
      );
    return () => {
      live = false;
    };
  }, [engine, docId, srcIndex, ocr, active]);
  return state;
}
