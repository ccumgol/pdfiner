import { describe, expect, it } from "vitest";
import {
  appendPages,
  deletePages,
  displaySize,
  duplicatePages,
  insertBeforeKey,
  insertPages,
  moveBeforeKey,
  movePages,
  pagesFromDoc,
  pastePages,
  rotatePages,
  type PageRef,
} from "./pages";

function make(n: number, docId = 1): PageRef[] {
  return pagesFromDoc(
    docId,
    Array.from({ length: n }, (_, index) => ({ index, width: 612, height: 792 })),
  );
}
const order = (list: PageRef[]) => list.map((p) => p.srcIndex);
const keysOf = (list: PageRef[], ...idx: number[]) => new Set(idx.map((i) => list[i].key));

describe("page list edits", () => {
  it("gives every page a unique key", () => {
    const list = [...make(3), ...make(3, 2)];
    expect(new Set(list.map((p) => p.key)).size).toBe(6);
  });

  it("appends pages from another document (merge)", () => {
    const merged = appendPages(make(2), make(1, 7));
    expect(merged.map((p) => p.docId)).toEqual([1, 1, 7]);
  });

  it("rotates only selected pages and wraps around", () => {
    const list = make(3);
    const once = rotatePages(list, keysOf(list, 1), -90);
    expect(once.map((p) => p.rotation)).toEqual([0, 270, 0]);
    expect(rotatePages(once, keysOf(once, 1), 90)[1].rotation).toBe(0);
    expect(list[1].rotation).toBe(0); // original untouched
  });

  it("deletes and duplicates selected pages", () => {
    const list = make(4);
    expect(order(deletePages(list, keysOf(list, 0, 2)))).toEqual([1, 3]);
    const dup = duplicatePages(list, keysOf(list, 1));
    expect(order(dup)).toEqual([0, 1, 1, 2, 3]);
    expect(dup[1].key).not.toBe(dup[2].key);
  });

  it("moves a selection before a target or to the end", () => {
    const list = make(5);
    expect(order(movePages(list, keysOf(list, 3, 4), list[1].key))).toEqual([0, 3, 4, 1, 2]);
    expect(order(movePages(list, keysOf(list, 0), null))).toEqual([1, 2, 3, 4, 0]);
    expect(order(movePages(list, keysOf(list, 2), list[2].key))).toEqual([0, 1, 2, 3, 4]);
    expect(order(movePages(list, keysOf(list, 2), "missing"))).toEqual([0, 1, 2, 3, 4]);
  });

  it("swaps width and height for quarter turns", () => {
    const [p] = make(1);
    expect(displaySize({ ...p, rotation: 90 })).toEqual({ width: 792, height: 612 });
    expect(displaySize({ ...p, rotation: 180 })).toEqual({ width: 612, height: 792 });
  });
});

describe("insertPages", () => {
  it("puts dropped pages before the page under the pointer", () => {
    const list = make(3);
    const out = insertPages(list, make(2, 9), list[1].key);
    expect(out.map((p) => p.docId)).toEqual([1, 9, 9, 1, 1]);
  });

  it("appends when there is no page under the pointer", () => {
    const list = make(2);
    expect(insertPages(list, make(1, 9), null).map((p) => p.docId)).toEqual([1, 1, 9]);
    expect(insertPages(list, make(1, 9), "gone").map((p) => p.docId)).toEqual([1, 1, 9]);
  });
});

describe("insertBeforeKey", () => {
  const order = ["a", "b", "c", "d"];
  it("lands after the target when dragging forward", () => {
    expect(insertBeforeKey(order, "a", "c")).toBe("d");
    expect(insertBeforeKey(order, "a", "d")).toBeNull();
  });
  it("lands before the target when dragging backward", () => {
    expect(insertBeforeKey(order, "d", "b")).toBe("b");
  });
  it("returns null for unknown keys", () => {
    expect(insertBeforeKey(order, "x", "b")).toBeNull();
  });
});

describe("moving by a step or to an end", () => {
  const all = ["a", "b", "c", "d", "e"];
  const moved = (keys: string[], to: Parameters<typeof moveBeforeKey>[2]) => {
    const list = make(5).map((p, i) => ({ ...p, key: all[i] }));
    const set = new Set(keys);
    return movePages(list, set, moveBeforeKey(all, set, to)).map((p) => p.key).join("");
  };

  it("puts the selected pages where asked, together", () => {
    expect(moved(["c"], "first")).toBe("cabde");
    expect(moved(["b", "d"], "last")).toBe("acebd");
    expect(moved(["c", "d"], "back")).toBe("acdbe");
    expect(moved(["b", "c"], "forward")).toBe("adbce");
  });

  it("changes nothing at the ends", () => {
    expect(moved(["a"], "back")).toBe("abcde");
    expect(moved(["e"], "forward")).toBe("abcde");
    expect(moved(all, "first")).toBe("abcde");
  });
});

describe("pastePages", () => {
  const withEntry = (p: PageRef): PageRef => ({ ...p, bookmarks: [{ id: "b1", title: "One", level: 1 }] });

  it("adds the pages under new keys, before the given page", () => {
    const list = make(3);
    const { pages, keys } = pastePages(list, [list[2]], list[1].key);
    expect(order(pages)).toEqual([0, 2, 1, 2]);
    expect(pages[1].key).toBe(keys[0]);
    expect(new Set(pages.map((p) => p.key)).size).toBe(4);
  });

  it("keeps contents entries of cut pages, but never has one twice", () => {
    const [a, b] = make(2);
    const cut = withEntry(b);
    const once = pastePages([a], [cut], null).pages;
    expect(once[1].bookmarks).toHaveLength(1);
    expect(pastePages(once, [cut], null).pages[2].bookmarks).toBeUndefined();
  });

  it("takes the form entries the document has now", () => {
    const [a, b] = make(2).map((p) => ({ ...p, fields: { name: "new" } }));
    const { pages } = pastePages([a], [{ ...b, fields: { name: "old" } }], null);
    expect(pages[1].fields).toEqual({ name: "new" });
  });
});
