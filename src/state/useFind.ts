// Find in the document (Cmd/Ctrl+F): looks through the pages one after the
// other while the text is typed, again after every edit, and keeps which
// place is the current one.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { firstHit, hitsOn, stepHit, type Hit } from "../model/find";
import type { ViewState } from "./useView";
import type { Workspace } from "./useWorkspace";

/** Wait this long after the last key before looking. */
const TYPING_MS = 200;

type Found = {
  readonly hits: readonly Hit[];
  /** Pages with nothing to search: scans whose text is not recognized. */
  readonly textless: number;
};
const NOTHING: Found = { hits: [], textless: 0 };

async function findAll(ws: Workspace, query: string, shown: ViewState["shown"], stopped: () => boolean): Promise<Found | null> {
  const hits: Hit[] = [];
  let textless = 0;
  for (const page of ws.pages) {
    const own = await ws.engine().call("search", { docId: page.docId, index: page.srcIndex, query });
    if (stopped()) return null;
    const fields = ws.sources.find((s) => s.docId === page.docId)?.fields ?? [];
    hits.push(...hitsOn(page, query, own.hits, fields, shown));
    if (!own.hasText && !page.ocr) textless++;
  }
  return { hits, textless };
}

export function useFind(ws: Workspace, views: ViewState, onError: (err: unknown) => void) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found>(NOTHING);
  const [index, setIndex] = useState(0);
  /** The text `found` is for; null while looking. */
  const [done, setDone] = useState<string | null>(null);
  /** Bumped to put the cursor back into the find box. */
  const [focus, setFocus] = useState(0);
  const { shown, currentKey, follow, view, setView } = views;
  const latest = useRef({ ws, currentKey, done });
  latest.current = { ws, currentKey, done };
  const needle = query.trim();

  useEffect(() => {
    if (!open) return;
    let stop = false;
    const timer = setTimeout(async () => {
      try {
        const same = latest.current.done === needle;
        const next = needle === "" ? NOTHING : await findAll(latest.current.ws, needle, shown, () => stop);
        if (stop || !next) return;
        setFound(next);
        // After an edit the place stays; a new text starts at the page in view.
        if (same) setIndex((i) => Math.min(i, Math.max(0, next.hits.length - 1)));
        else goTo(next.hits, firstHit(next.hits, latest.current.ws.order, latest.current.currentKey));
        setDone(needle);
      } catch (err) {
        if (!stop) onError(err);
      }
    }, TYPING_MS);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [open, needle, ws.pages, shown, onError]);

  const goTo = useCallback((hits: readonly Hit[], i: number) => {
    setIndex(i);
    if (hits[i]) follow(hits[i].pageKey);
  }, [follow]);

  const step = (delta: 1 | -1) => goTo(found.hits, stepHit(index, found.hits.length, delta));
  const active = open ? (found.hits[index] ?? null) : null;
  const marked = useMemo(() => ({ hits: open ? found.hits : [], active }), [open, found, active]);

  return {
    open,
    query,
    setQuery,
    count: found.hits.length,
    index,
    /** The shown result belongs to the text in the box. */
    ready: needle !== "" && done === needle,
    textless: found.textless,
    focus,
    show: () => {
      if (!view.sidebar) setView({ sidebar: true });
      setOpen(true);
      setFocus((n) => n + 1);
    },
    close: () => {
      setOpen(false);
      setDone(null);
      setFound(NOTHING);
    },
    next: () => step(1),
    prev: () => step(-1),
    /** The places to mark on the pages. */
    marked,
  };
}

export type FindState = ReturnType<typeof useFind>;
export type FoundMarks = FindState["marked"];
