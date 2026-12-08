// The straighten step's draft: per-page tilt corrections and quarter turns,
// previewed until approved, with its own undo history so Cmd+Z steps back
// through what was changed on that step before anything is applied.
import type { PageRef, Rotation } from "./pages";

export type PageDraft = {
  /** Tilt corrections (degrees, clockwise) by page key. */
  readonly skews: ReadonlyMap<string, number>;
  /** Extra rotations by page key. */
  readonly rotations: ReadonlyMap<string, Rotation>;
};

export const EMPTY_DRAFT: PageDraft = { skews: new Map(), rotations: new Map() };

/** The pages with the draft's angles and rotations applied. */
export function applyPageDraft(pages: readonly PageRef[], draft: PageDraft): PageRef[] {
  return pages.map((p) => {
    const skew = draft.skews.get(p.key);
    const rotation = draft.rotations.get(p.key);
    const changed = (skew !== undefined && skew !== (p.skew ?? 0)) || (rotation !== undefined && rotation !== p.rotation);
    return changed ? { ...p, skew: skew ?? p.skew, rotation: rotation ?? p.rotation } : p;
  });
}

/** The current angles and rotations of the pages a draft touches, to undo it later. */
export function snapshotOf(pages: readonly PageRef[], draft: PageDraft): PageDraft {
  const keys = new Set([...draft.skews.keys(), ...draft.rotations.keys()]);
  const touched = pages.filter((p) => keys.has(p.key));
  return {
    skews: new Map(touched.map((p) => [p.key, p.skew ?? 0])),
    rotations: new Map(touched.map((p) => [p.key, p.rotation])),
  };
}

export function turned(r: Rotation, delta: 90 | -90): Rotation {
  return ((((r + delta) % 360) + 360) % 360) as Rotation;
}

export type DraftHistory<T> = {
  readonly current: T | null;
  readonly past: readonly (T | null)[];
  readonly future: readonly (T | null)[];
  /** Changes with the same tag in a row count as one step (e.g. dragging one page's angle). */
  readonly tag?: string;
};

export const emptyDraftHistory = <T>(): DraftHistory<T> => ({ current: null, past: [], future: [] });

export function pushDraft<T>(h: DraftHistory<T>, next: T, tag?: string): DraftHistory<T> {
  if (tag !== undefined && tag === h.tag) return { ...h, current: next, future: [] };
  return { current: next, past: [...h.past, h.current], future: [], tag };
}

export function undoDraft<T>(h: DraftHistory<T>): DraftHistory<T> {
  if (h.past.length === 0) return h;
  return { current: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.current, ...h.future] };
}

export function redoDraft<T>(h: DraftHistory<T>): DraftHistory<T> {
  const [next, ...rest] = h.future;
  if (h.future.length === 0) return h;
  return { current: next ?? null, past: [...h.past, h.current], future: rest };
}
