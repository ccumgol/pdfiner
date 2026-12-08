// Text recognition over the selected pages, or all of them (M10-7, M10-8):
// one page at a time with progress and Stop. The text found is put on the
// pages as one undoable step, also when stopped part way.
import { useCallback, useRef, useState } from "react";
import type { Messages } from "../i18n/messages";
import { linesOnPage, type OcrLine } from "../model/ocr";
import type { PageRef } from "../model/pages";
import { recognize } from "../platform/ocr";
import type { Workspace } from "./useWorkspace";

/** Picture sharpness for recognition, and the largest picture side. */
const OCR_DPI = 300;
const MAX_SIDE_PX = 4000;

export type OcrState =
  | { kind: "idle" }
  | { kind: "running"; done: number; total: number }
  | { kind: "done"; message: string; error?: boolean };

type Found = { lines: Map<string, readonly OcrLine[]>; skipped: number; missingKorean: boolean };

const dpiFor = (p: PageRef) => Math.min(OCR_DPI, (MAX_SIDE_PX * 72) / Math.max(p.width, p.height));

/** Recognizes one page; null when it already has text. */
export async function recognizePage(ws: Workspace, page: PageRef) {
  const picture = await ws.engine().call("ocrPicture", {
    docId: page.docId,
    index: page.srcIndex,
    dpi: dpiFor(page),
    ...(page.skew ? { skew: page.skew } : {}),
  });
  if (picture.hasText) return null;
  const { lines, missingKorean } = await recognize(picture.png);
  return { lines: linesOnPage(lines, picture.box), missingKorean };
}

function summary(t: Messages, found: Found, stopped: boolean): string {
  const pages = found.lines.size;
  const main = stopped ? t.ocrStopped(pages) : pages === 0 ? t.ocrNothing : t.ocrDone(pages, found.skipped);
  return found.missingKorean ? `${main} ${t.ocrNoKorean}` : main;
}

export function useOcr(ws: Workspace, t: Messages) {
  const [state, setState] = useState<OcrState>({ kind: "idle" });
  const stopRef = useRef(false);

  const start = useCallback(async () => {
    const chosen = ws.pages.filter((p) => ws.selection.keys.has(p.key));
    const targets = chosen.length > 0 ? chosen : ws.pages;
    const found: Found = { lines: new Map(), skipped: 0, missingKorean: false };
    stopRef.current = false;
    try {
      for (const [i, page] of targets.entries()) {
        if (stopRef.current) break;
        setState({ kind: "running", done: i + 1, total: targets.length });
        const result = await recognizePage(ws, page);
        if (!result) {
          found.skipped += 1;
          continue;
        }
        found.lines.set(page.key, result.lines);
        found.missingKorean ||= result.missingKorean;
      }
      if (found.lines.size > 0) await ws.ocrPages(found.lines);
      setState({ kind: "done", message: summary(t, found, stopRef.current) });
    } catch (err) {
      // Keep what was found before the failure.
      if (found.lines.size > 0) await ws.ocrPages(found.lines);
      const message = err instanceof Error ? err.message : String(err);
      setState({ kind: "done", message: t.ocrFailed(message), error: true });
    }
  }, [t, ws]);

  const stop = useCallback(() => {
    stopRef.current = true;
  }, []);

  const dismiss = useCallback(() => setState({ kind: "idle" }), []);

  return { state, start, stop, dismiss };
}
