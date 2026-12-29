import { describe, expect, it } from "vitest";
import { boxBetween, boxSelect, touchedBy } from "./marquee";
import { emptySelection } from "./selection";

/** Two columns of 50 px thumbnails, 10 px apart. */
const rect = (key: string, col: number, row: number) => ({ key, left: col * 60, top: row * 60, right: col * 60 + 50, bottom: row * 60 + 50 });
const rects = [rect("a", 0, 0), rect("b", 1, 0), rect("c", 0, 1), rect("d", 1, 1)];

describe("dragging a box over thumbnails", () => {
  it("takes the pages it touches, whichever way it is dragged", () => {
    expect(touchedBy(boxBetween({ x: 100, y: 100 }, { x: 65, y: 10 }), rects)).toEqual(["b", "d"]);
    expect(touchedBy(boxBetween({ x: 52, y: 0 }, { x: 58, y: 200 }), rects)).toEqual([]);
  });

  it("goes by height alone in a single column", () => {
    expect(touchedBy(boxBetween({ x: -20, y: 40 }, { x: -18, y: 70 }), [rects[0], rects[2]], true)).toEqual(["a", "c"]);
  });

  it("replaces the selection, or adds to the one it started with", () => {
    expect([...boxSelect(emptySelection, ["b", "c"]).keys]).toEqual(["b", "c"]);
    expect(boxSelect(emptySelection, ["b", "c"]).anchor).toBe("b");
    const kept = { keys: new Set(["a"]), anchor: "a" };
    expect(boxSelect(kept, ["c"])).toEqual({ keys: new Set(["a", "c"]), anchor: "a" });
    expect(boxSelect(kept, []).keys).toEqual(new Set(["a"]));
  });
});
