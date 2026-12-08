// The paper & placement step: paper size, position options and detected
// content give a crop draft for every page, previewed until approved.
// Detected content is kept after approval for the "check pages" step.
import { useMemo, useState } from "react";
import { paperSize, type CropRect, type PaperId, type Size } from "../../model/crop";
import type { PageRef } from "../../model/pages";
import { cropsOf, DEFAULT_PLACE, placeFrames, shiftCrop, type PlaceOptions } from "../../model/wizard";
import type { Workspace } from "../useWorkspace";
import type { Measure } from "./useMeasure";

/** A paper size, or "keep": leave the pages as they are (no cropping). */
export type WizardPaper = PaperId | "keep";

const DEFAULT_PAPER: WizardPaper = "keep";
const DEFAULT_CUSTOM_MM: Size = { width: 182, height: 257 };

export function useWizardPlace(ws: Workspace, measure: Measure) {
  const [paper, setPaper] = useState<WizardPaper>(DEFAULT_PAPER);
  const [customMm, setCustomMm] = useState<Size>(DEFAULT_CUSTOM_MM);
  const [options, setOptions] = useState<PlaceOptions>(DEFAULT_PLACE);
  const [contents, setContents] = useState<Map<string, CropRect | null> | null>(null);
  const [pending, setPending] = useState(false); // a draft is waiting for approval
  const [snapshot, setSnapshot] = useState<Map<string, CropRect | undefined> | null>(null);
  // Hand-made moves of single frames (display space, points), by page key.
  const [offsets, setOffsets] = useState<ReadonlyMap<string, { dx: number; dy: number }>>(new Map());

  const keep = paper === "keep";
  const size = useMemo(() => (paper === "keep" ? null : paperSize(paper, customMm)), [paper, customMm]);
  const frames = useMemo(() => {
    if (!contents || !size) return null;
    const placed = placeFrames(ws.pages, contents, size, options);
    for (const p of ws.pages) {
      const off = offsets.get(p.key);
      const crop = placed.get(p.key);
      if (off && crop) placed.set(p.key, shiftCrop(p, crop, off.dx, off.dy));
    }
    return placed;
  }, [contents, size, options, offsets, ws.pages]);
  const draft = pending ? frames : null;

  /** Detects content on `pages` (already deskewed as previewed) and drafts frames. */
  const detect = async (pages: readonly PageRef[]) => {
    const found = await measure.measureAll(pages, async (p) => {
      const { rect } = await ws.engine().call("detectContent", { docId: p.docId, index: p.srcIndex, skew: p.skew ?? 0 });
      return rect;
    });
    if (!found) return;
    setContents(found);
    setOffsets(new Map());
    setPending(true);
  };

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    if (contents) setPending(true); // changed options give a new draft
  };

  const changeOffsets = (f: (m: Map<string, { dx: number; dy: number }>) => void) => {
    setOffsets((m) => {
      const next = new Map(m);
      f(next);
      return next;
    });
    if (contents) setPending(true);
  };

  /** Moves one page's frame by (dx, dy) points as seen on screen. */
  const nudge = (key: string, dx: number, dy: number) =>
    changeOffsets((m) => {
      const old = m.get(key) ?? { dx: 0, dy: 0 };
      m.set(key, { dx: old.dx + dx, dy: old.dy + dy });
    });

  /** Puts one page's frame back where the placement put it. */
  const resetMove = (key: string) => changeOffsets((m) => void m.delete(key));

  const approve = async () => {
    if (!draft) return;
    const before = cropsOf(ws.pages, new Set(draft.keys()));
    await ws.setCropMap(draft);
    setSnapshot(before);
    setPending(false);
  };

  const revert = async () => {
    if (snapshot) await ws.setCropMap(snapshot);
    setSnapshot(null);
  };

  return {
    paper,
    setPaper: change<WizardPaper>(setPaper),
    customMm,
    setCustomMm: change(setCustomMm),
    options,
    setOptions: change(setOptions),
    keep,
    paperReady: size !== null,
    // With "keep" nothing is placed, so no content check on the next step.
    contents: keep ? null : contents,
    draft,
    detect,
    nudge,
    resetMove,
    moved: (key: string) => offsets.has(key),
    approve,
    revert,
    approved: snapshot !== null,
  };
}

export type WizardPlace = ReturnType<typeof useWizardPlace>;
