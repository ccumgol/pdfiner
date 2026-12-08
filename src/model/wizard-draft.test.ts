import { describe, expect, it } from "vitest";
import type { PageRef } from "./pages";
import {
  applyPageDraft,
  emptyDraftHistory,
  pushDraft,
  redoDraft,
  snapshotOf,
  turned,
  undoDraft,
  type PageDraft,
} from "./wizard-draft";

const page = (key: string, extra: Partial<PageRef> = {}): PageRef => ({
  key,
  docId: 1,
  srcIndex: 0,
  rotation: 0,
  width: 612,
  height: 792,
  ...extra,
});

describe("applyPageDraft and snapshotOf", () => {
  it("applies angles and quarter turns, keeps untouched pages as they are", () => {
    const pages = [page("a"), page("b", { skew: 1 })];
    const draft: PageDraft = { skews: new Map([["a", 2]]), rotations: new Map([["b", 90]]) };
    const out = applyPageDraft(pages, draft);
    expect(out[0]).toMatchObject({ skew: 2, rotation: 0 });
    expect(out[1]).toMatchObject({ skew: 1, rotation: 90 });
    expect(applyPageDraft(pages, { skews: new Map(), rotations: new Map() })[0]).toBe(pages[0]);
  });

  it("snapshots what a draft changes so applying the snapshot undoes it", () => {
    const pages = [page("a", { rotation: 90 }), page("b")];
    const draft: PageDraft = { skews: new Map([["a", -1]]), rotations: new Map([["a", 180]]) };
    const before = snapshotOf(pages, draft);
    const undone = applyPageDraft(applyPageDraft(pages, draft), before);
    expect(undone[0]).toMatchObject({ rotation: 90, skew: 0 });
    expect(before.skews.has("b")).toBe(false);
  });
});

describe("turned", () => {
  it("wraps around in quarter turns", () => {
    expect(turned(0, -90)).toBe(270);
    expect(turned(270, 90)).toBe(0);
  });
});

describe("draft history", () => {
  it("undoes and redoes steps, merging changes with the same tag", () => {
    let h = emptyDraftHistory<number>();
    h = pushDraft(h, 1);
    h = pushDraft(h, 2, "drag");
    h = pushDraft(h, 3, "drag");
    expect(h.current).toBe(3);
    h = undoDraft(h);
    expect(h.current).toBe(1);
    h = undoDraft(h);
    expect(h.current).toBeNull();
    expect(undoDraft(h)).toBe(h);
    h = redoDraft(redoDraft(h));
    expect(h.current).toBe(3);
    expect(redoDraft(h)).toBe(h);
  });

  it("starts a new step after an undo even with the same tag", () => {
    let h = pushDraft(pushDraft(emptyDraftHistory<number>(), 1, "x"), 2, "y");
    h = undoDraft(h);
    h = pushDraft(h, 5, "x");
    expect(h.current).toBe(5);
    expect(undoDraft(h).current).toBe(1);
  });
});
