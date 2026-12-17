import { describe, expect, it } from "vitest";
import { groupOf, groupsIn, looseTexts, shownMarks } from "./annots-shown";
import type { Mark } from "./marks";
import type { PageRef } from "./pages";
import { inkMarkFor } from "./signatures";

const rect = { x: 0, y: 0, width: 10, height: 10 };
const highlight: Mark = { id: "h", kind: "highlight", rect, color: [1, 1, 0] };
const flag: Mark = { id: "f", kind: "signhere", rect };
const picture: Mark = { id: "i", kind: "image", rect, asset: "a" };
const stamp: Mark = { ...picture, id: "s", signed: true };
const signature: Mark = inkMarkFor({ id: "x", kind: "ink", strokes: [[{ x: 0, y: 0 }, { x: 1, y: 1 }]], aspect: 2 }, rect);
const whiteout: Mark = { id: "w", kind: "whiteout", rect };
const mosaic: Mark = { id: "m", kind: "mosaic", rect, effect: "blur", strength: 4 };
const all = [highlight, flag, picture, stamp, signature, whiteout, mosaic];
const page = (extra: Partial<PageRef> = {}): PageRef => ({ key: "p", docId: 1, srcIndex: 0, rotation: 0, width: 612, height: 792, ...extra });

describe("hiding annotations", () => {
  it("puts signatures and stamps in a group of their own, Sign Here flags with the notes", () => {
    expect(all.map(groupOf)).toEqual(["annots", "annots", "annots", "signed", "signed", null, null]);
  });

  it("hides each group by itself and keeps everything that changes the page", () => {
    expect(shownMarks(all, { annots: false, signed: true })).toEqual([stamp, signature, whiteout, mosaic]);
    expect(shownMarks(all, { annots: true, signed: false })).toEqual([highlight, flag, picture, whiteout, mosaic]);
    expect(shownMarks(all, { annots: false, signed: false })).toEqual([whiteout, mosaic]);
  });

  it("keeps text filled into the page and tells which other text boxes would go", () => {
    const remark: Mark = { id: "t", kind: "text", rect, text: " Check this ", size: 12, color: [0, 0, 0] };
    const name: Mark = { ...remark, id: "n", text: "Hong Gildong", filled: true };
    expect([remark, name].map(groupOf)).toEqual(["annots", null]);
    expect(looseTexts([page(), page({ marks: [remark, name, highlight] })])).toEqual(["Check this"]);
  });

  it("finds the groups among the marks and in the file itself", () => {
    expect(groupsIn([page(), page({ marks: [whiteout] })])).toEqual({ annots: false, signed: false });
    expect(groupsIn([page(), page({ marks: [whiteout, highlight] })])).toEqual({ annots: true, signed: false });
    expect(groupsIn([page({ marks: [stamp] })])).toEqual({ annots: false, signed: true });
    expect(groupsIn([page({ annots: true }), page({ signed: true })])).toEqual({ annots: true, signed: true });
  });
});
