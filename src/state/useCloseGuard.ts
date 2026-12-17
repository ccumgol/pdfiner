// Keeps unsaved work from being lost when the window closes, the app quits
// or (in a browser) the page is left. Covers both documents of a window.
import { useEffect, useRef, useState } from "react";
import { onWindowClose, reportUnsaved, showThisWindow, warnBeforeLeaving } from "../platform/closing";
import { mayClose, type CloseAnswer } from "./may-close";
import type { Doc } from "./useDocument";

/** The question on screen: the document's name and where the answer goes. */
export type CloseQuestion = { readonly name: string; readonly answer: (a: CloseAnswer) => void };

export function useCloseGuard(docs: readonly Doc[], onError: (err: unknown) => void) {
  const [question, setQuestion] = useState<CloseQuestion | null>(null);
  const latest = useRef(docs);
  latest.current = docs;
  const asking = useRef(false);
  // An open tool may hold an edit that is not in the page list yet, so it counts too.
  const unsaved = docs.some((d) => d.ws.unsaved || d.editing);

  useEffect(() => {
    const ask = (i: number) =>
      new Promise<CloseAnswer>((resolve) => {
        const answer = (a: CloseAnswer) => {
          setQuestion(null);
          resolve(a);
        };
        setQuestion({ name: latest.current[i].io.workingName ?? "", answer });
        showThisWindow().catch(onError);
      });
    return onWindowClose(async () => {
      // Closing again while the question is open changes nothing.
      if (asking.current) return false;
      asking.current = true;
      try {
        return await mayClose(latest.current.length, (i) => latest.current[i].closing, ask);
      } catch (err) {
        onError(err);
        return false;
      } finally {
        asking.current = false;
      }
    });
  }, [onError]);

  useEffect(() => {
    reportUnsaved(unsaved).catch(onError);
    return unsaved ? warnBeforeLeaving() : undefined;
  }, [unsaved, onError]);

  return question;
}
