// Deskew on the adjust screen: the angle being tried on the current page
// (shown live, applied on request), detection for the current page, and
// automatic straightening of every page in the scope.
import { useEffect, useState } from "react";
import type { PageRef } from "../model/pages";
import { clampSkew } from "../model/skew";
import type { Workspace } from "./useWorkspace";

export type SkewNotice =
  | { key: "skewNone" | "detectFailed" }
  | { key: "progress"; n: number; total: number }
  | { key: "done"; n: number };

export function useSkew(ws: Workspace, page: PageRef | undefined) {
  const [draft, setDraftRaw] = useState(page?.skew ?? 0);
  const [notice, setNotice] = useState<SkewNotice | null>(null);
  const [busy, setBusy] = useState(false);
  const [guides, setGuides] = useState(true);

  // Another page, or the page's applied skew changing, resets the draft.
  useEffect(() => {
    setDraftRaw(page?.skew ?? 0);
  }, [page?.key, page?.skew]);
  // A message about one page does not carry over to the next.
  useEffect(() => setNotice(null), [page?.key]);

  const setDraft = (deg: number) => setDraftRaw(clampSkew(deg));
  const turn = (delta: number) => setDraftRaw((d) => clampSkew(d + delta));
  const changed = draft !== (page?.skew ?? 0);
  const apply = async () => {
    if (page && changed) await ws.skewPages(new Map([[page.key, draft]]));
  };

  const measure = async (p: PageRef): Promise<number | null> => {
    const { degrees } = await ws.engine().call("detectSkew", { docId: p.docId, index: p.srcIndex, rotation: p.rotation });
    return degrees;
  };

  const detect = async () => {
    if (!page) return;
    try {
      const degrees = await measure(page);
      if (degrees === null) setNotice({ key: "skewNone" });
      else {
        setDraft(degrees);
        setNotice(null);
      }
    } catch {
      setNotice({ key: "detectFailed" });
    }
  };

  /** Measures each target page in turn, then applies all angles as one undoable step. */
  const autoAll = async (targets: ReadonlySet<string>) => {
    const pages = ws.pages.filter((p) => targets.has(p.key));
    const angles = new Map<string, number>();
    setBusy(true);
    try {
      for (const [i, p] of pages.entries()) {
        setNotice({ key: "progress", n: i + 1, total: pages.length });
        const degrees = await measure(p);
        if (degrees !== null) angles.set(p.key, degrees);
      }
      await ws.skewPages(angles);
      setNotice({ key: "done", n: angles.size });
    } catch {
      setNotice({ key: "detectFailed" });
    } finally {
      setBusy(false);
    }
  };

  return { draft, setDraft, turn, changed, apply, detect, autoAll, notice, busy, guides, setGuides };
}

export type SkewState = ReturnType<typeof useSkew>;
