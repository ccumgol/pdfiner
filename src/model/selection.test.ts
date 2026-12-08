import { describe, expect, it } from "vitest";
import { clickSelect, emptySelection, pruneSelection, selectAll, selectedInOrder } from "./selection";

const order = ["a", "b", "c", "d", "e"];
const plain = { toggle: false, range: false };
const keys = (s: { keys: ReadonlySet<string> }) => [...s.keys].sort();

describe("selection", () => {
  it("plain click selects one page", () => {
    const s = clickSelect(selectAll(order), order, "c", plain);
    expect(keys(s)).toEqual(["c"]);
  });

  it("toggle click adds and removes", () => {
    let s = clickSelect(emptySelection, order, "a", plain);
    s = clickSelect(s, order, "c", { toggle: true, range: false });
    expect(keys(s)).toEqual(["a", "c"]);
    s = clickSelect(s, order, "a", { toggle: true, range: false });
    expect(keys(s)).toEqual(["c"]);
  });

  it("shift click selects a range from the anchor in either direction", () => {
    let s = clickSelect(emptySelection, order, "d", plain);
    s = clickSelect(s, order, "b", { toggle: false, range: true });
    expect(keys(s)).toEqual(["b", "c", "d"]);
    s = clickSelect(s, order, "e", { toggle: false, range: true });
    expect(keys(s)).toEqual(["d", "e"]);
  });

  it("prunes deleted pages and keeps identity when nothing changed", () => {
    const s = selectAll(order);
    expect(pruneSelection(s, order)).toBe(s);
    const pruned = pruneSelection(s, ["a", "c"]);
    expect(keys(pruned)).toEqual(["a", "c"]);
    expect(pruneSelection({ keys: new Set(["x"]), anchor: "x" }, order).anchor).toBeNull();
  });

  it("lists selected keys in page order", () => {
    const s = { keys: new Set(["d", "a"]), anchor: "d" };
    expect(selectedInOrder(s, order)).toEqual(["a", "d"]);
  });
});
