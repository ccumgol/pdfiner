import { describe, expect, it } from "vitest";
import { cornersFor, selectsWhenMade, colorGroup, DEFAULT_STYLE, draftMark, hitTest, isUsable, newTextMark, resizeFromCorner, straightStroke, toolOf } from "./mark-draft";
import type { Mark } from "./marks";
import { penLook } from "./shapes";

const a = { x: 50, y: 60 };
const b = { x: 10, y: 20 };
const page = { x: 0, y: 0, width: 600, height: 800 };

describe("draftMark", () => {
  it("makes a rect from any drag direction", () => {
    expect(draftMark("rect", "r", a, b, DEFAULT_STYLE)).toMatchObject({ kind: "rect", rect: { x: 10, y: 20, width: 40, height: 40 }, fill: null });
  });

  it("fills shapes with the line colour when asked", () => {
    const m = draftMark("ellipse", "e", a, b, { ...DEFAULT_STYLE, fill: true });
    expect(m).toMatchObject({ fill: DEFAULT_STYLE.color });
  });

  it("keeps the direction of lines and the whole pen path", () => {
    expect(draftMark("arrow", "x", a, b, DEFAULT_STYLE)).toMatchObject({ from: a, to: b });
    const ink = draftMark("ink", "i", a, b, DEFAULT_STYLE, [a, { x: 1, y: 1 }, b]);
    expect(ink.kind === "ink" && ink.strokes[0]).toHaveLength(3);
  });
});

describe("the freehand highlighter", () => {
  it("makes a see-through pen stroke as wide as chosen", () => {
    const m = draftMark("marker", "m", a, b, { ...DEFAULT_STYLE, markerWidth: 18 }, [a, b]);
    expect(m).toMatchObject({ kind: "ink", pen: "marker", strokes: [[a, b]] });
    expect(m.kind === "ink" && penLook(m.pen, m.width)).toMatchObject({ width: 18, multiply: true });
    expect(toolOf(m)).toBe("marker");
    expect(toolOf(draftMark("ink", "i", a, b, DEFAULT_STYLE, [a, b]))).toBe("ink");
  });

  it("draws a straight line with Shift, level or upright when nearly so", () => {
    expect(straightStroke(a, { x: 250, y: 70 })).toEqual([a, { x: 250, y: 60 }]);
    expect(straightStroke(a, { x: 55, y: 200 })).toEqual([a, { x: 50, y: 200 }]);
    expect(straightStroke(a, b)).toEqual([a, b]);
  });
});

describe("isUsable", () => {
  it("drops clicks that drew nothing", () => {
    expect(isUsable(draftMark("rect", "r", a, a, DEFAULT_STYLE))).toBe(false);
    expect(isUsable(draftMark("line", "l", a, { x: 52, y: 60 }, DEFAULT_STYLE))).toBe(false);
    expect(isUsable(draftMark("line", "l", a, b, DEFAULT_STYLE))).toBe(true);
  });
});

describe("newTextMark", () => {
  it("stays on the page near the right edge", () => {
    const m = newTextMark("t", { x: 590, y: 790 }, DEFAULT_STYLE, page);
    expect(m.rect.x + m.rect.width).toBeLessThanOrEqual(600);
    expect(m.rect.y + m.rect.height).toBeLessThanOrEqual(800);
  });
});

describe("hitTest", () => {
  const marks: Mark[] = [
    { id: "low", kind: "whiteout", rect: { x: 0, y: 0, width: 100, height: 100 } },
    { id: "top", kind: "whiteout", rect: { x: 50, y: 50, width: 100, height: 100 } },
  ];
  it("finds the topmost mark", () => {
    expect(hitTest(marks, { x: 60, y: 60 })?.id).toBe("top");
    expect(hitTest(marks, { x: 10, y: 10 })?.id).toBe("low");
    expect(hitTest(marks, { x: 300, y: 300 })).toBeNull();
  });
});

describe("resizeFromCorner", () => {
  const bounds = { x: 10, y: 10, width: 100, height: 50 };
  it("moves the bottom-right corner", () => {
    expect(resizeFromCorner(bounds, { x: 60, y: 110 }, false)).toEqual({ x: 10, y: 10, width: 50, height: 100 });
  });
  it("keeps the shape of pictures", () => {
    const r = resizeFromCorner(bounds, { x: 210, y: 20 }, true);
    expect(r.width / r.height).toBeCloseTo(2);
  });
  it("keeps the opposite corner in place, whichever corner is dragged", () => {
    const { width, height } = bounds;
    const [right, bottom] = [bounds.x + width, bounds.y + height];
    const nw = resizeFromCorner(bounds, { x: right - 30, y: bottom - 20 }, false, "nw");
    expect(nw).toEqual({ x: right - 30, y: bottom - 20, width: 30, height: 20 });
    const ne = resizeFromCorner(bounds, { x: bounds.x + 70, y: bottom - 20 }, false, "ne");
    expect(ne).toEqual({ x: bounds.x, y: bottom - 20, width: 70, height: 20 });
  });
  it("never turns a mark inside out", () => {
    const r = resizeFromCorner(bounds, { x: 9999, y: 9999 }, false, "nw");
    expect(r.width).toBeGreaterThan(0);
    expect(r.x + r.width).toBe(bounds.x + bounds.width);
  });
});

describe("handles of a mark just made", () => {
  const rect = { x: 0, y: 0, width: 100, height: 60 };
  it("are at one corner, the one shown at the bottom right", () => {
    expect(cornersFor({ id: "a", kind: "whiteout", rect }, false, 0)).toEqual(["se"]);
    expect(cornersFor({ id: "a", kind: "whiteout", rect }, false, 90)).toEqual(["ne"]);
  });
  it("are at every corner for a Sign Here flag, and for any mark with the select tool", () => {
    expect(cornersFor({ id: "a", kind: "signhere", rect }, false, 0)).toHaveLength(4);
    expect(cornersFor({ id: "a", kind: "whiteout", rect }, true, 0)).toHaveLength(4);
    expect(cornersFor({ id: "a", kind: "whiteout", rect }, true, 0, true)).toEqual(["se"]);
  });
  it("are left out for notes, and pen strokes are not selected", () => {
    expect(cornersFor({ id: "a", kind: "note", at: { x: 0, y: 0 }, text: "" }, true, 0)).toEqual([]);
    expect(selectsWhenMade({ id: "a", kind: "ink", strokes: [], color: [0, 0, 0], width: 1 })).toBe(false);
  });
});

describe("colorGroup", () => {
  it("keeps text, highlights and shapes apart", () => {
    expect(colorGroup("text")).toBe("text");
    expect(colorGroup("highlight")).toBe("highlight");
    expect(colorGroup("marker")).toBe("marker");
    expect(colorGroup("arrow")).toBe("shape");
    expect(colorGroup("ink")).toBe("shape");
    expect(colorGroup("whiteout")).toBeNull();
    expect(colorGroup("select")).toBeNull();
  });
});

describe("eraser strokes", () => {
  const path = [{ x: 10, y: 10 }, { x: 30, y: 10 }];
  const erase = draftMark("erase", "e", path[0], path[1], { ...DEFAULT_STYLE, eraserWidth: 10 }, path) as Mark & { kind: "erase" };

  it("keep the whole rubbed path and the brush size", () => {
    expect(erase).toEqual({ id: "e", kind: "erase", strokes: [path], width: 10 });
  });

  it("count a single press as a dot", () => {
    expect(isUsable({ ...erase, strokes: [[{ x: 5, y: 5 }]] })).toBe(true);
  });
});
