// The straighten step: a draft of tilt corrections (detected or set by
// hand) and quarter turns per page, previewed until approved. The draft
// has its own undo history; approving applies it as one undoable edit and
// keeps a snapshot so this step alone can be undone later.
import { useMemo, useState } from "react";
import type { PageRef } from "../../model/pages";
import { clampSkew } from "../../model/skew";
import { skewOutliers } from "../../model/wizard";
import {
  applyPageDraft,
  EMPTY_DRAFT,
  emptyDraftHistory,
  pushDraft,
  redoDraft,
  snapshotOf,
  turned,
  undoDraft,
  type DraftHistory,
  type PageDraft,
} from "../../model/wizard-draft";
import type { Workspace } from "../useWorkspace";
import type { Measure } from "./useMeasure";

export function useWizardSkew(ws: Workspace, measure: Measure) {
  const [history, setHistory] = useState<DraftHistory<PageDraft>>(emptyDraftHistory);
  const [measured, setMeasured] = useState<ReadonlySet<string>>(new Set());
  const [snapshot, setSnapshot] = useState<PageDraft | null>(null);
  const draft = history.current;

  const angleOf = (p: PageRef) => draft?.skews.get(p.key) ?? p.skew ?? 0;
  const rotationOf = (p: PageRef) => draft?.rotations.get(p.key) ?? p.rotation;
  const change = (f: (d: PageDraft) => PageDraft, tag?: string) =>
    setHistory((h) => pushDraft(h, f(h.current ?? EMPTY_DRAFT), tag));

  const outliers = useMemo(() => {
    const angles = ws.pages
      .filter((p) => measured.has(p.key))
      .map((p): [string, number] => [p.key, draft?.skews.get(p.key) ?? p.skew ?? 0]);
    return skewOutliers(ws.order, new Map(angles));
  }, [ws.order, ws.pages, measured, draft]);

  const detect = async (pages: readonly PageRef[]) => {
    const found = await measure.measureAll(pages, async (p) => {
      const rotation = rotationOf(p);
      const { degrees } = await ws.engine().call("detectSkew", { docId: p.docId, index: p.srcIndex, rotation });
      return degrees;
    });
    if (!found) return;
    const hits = [...found].filter((e): e is [string, number] => e[1] !== null);
    if (hits.length > 0) change((d) => ({ ...d, skews: new Map([...d.skews, ...hits]) }));
    setMeasured((m) => new Set([...m, ...hits.map(([k]) => k)]));
  };

  /** Sets the draft angle of one page (a hand-made angle counts as checked). */
  const setAngle = (key: string, deg: number) => {
    change((d) => ({ ...d, skews: new Map([...d.skews, [key, clampSkew(deg)]]) }), `angle:${key}`);
    setMeasured((m) => new Set([...m, key]));
  };

  /** Turns `pages` a quarter; the paper turns with them. */
  const turn = (pages: readonly PageRef[], delta: 90 | -90) =>
    change((d) => ({
      ...d,
      rotations: new Map([...d.rotations, ...pages.map((p): [string, PageRef["rotation"]] => [p.key, turned(rotationOf(p), delta)])]),
    }));

  const approve = async () => {
    if (!draft) return;
    const before = snapshotOf(ws.pages, draft);
    await ws.editPages("skew", (list) => applyPageDraft(list, draft));
    setSnapshot(before);
    setHistory(emptyDraftHistory());
  };

  const revert = async () => {
    if (snapshot) await ws.editPages("skew", (list) => applyPageDraft(list, snapshot));
    setSnapshot(null);
  };

  return {
    draft,
    measured,
    outliers,
    angleOf,
    detectAll: () => detect(ws.pages),
    detectOne: (p: PageRef) => detect([p]),
    setAngle,
    turn,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: () => setHistory(undoDraft),
    redo: () => setHistory(redoDraft),
    approve,
    revert,
    approved: snapshot !== null,
  };
}

export type WizardSkew = ReturnType<typeof useWizardSkew>;
