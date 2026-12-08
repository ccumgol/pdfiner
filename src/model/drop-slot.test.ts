import { describe, expect, it } from "vitest";
import { dropSlot, firstStill, type ThumbRect } from "./drop-slot";

// Two rows: a b c on top, d below.
const box = (key: string, col: number, row: number): ThumbRect => ({
  key,
  left: col * 100,
  top: row * 150,
  right: col * 100 + 80,
  bottom: row * 150 + 120,
});
const grid = [box("a", 0, 0), box("b", 1, 0), box("c", 2, 0), box("d", 0, 1)];

describe("dropSlot", () => {
  it("goes before a thumbnail when the pointer is on its left half", () => {
    expect(dropSlot(grid, 110, 60)).toEqual({ beforeKey: "b", anchor: "b", side: "before" });
  });

  it("goes after a thumbnail on its right half", () => {
    expect(dropSlot(grid, 170, 60)).toEqual({ beforeKey: "c", anchor: "b", side: "after" });
  });

  it("uses the line end of a row for the next row's first page", () => {
    expect(dropSlot(grid, 270, 60)).toEqual({ beforeKey: "d", anchor: "c", side: "after" });
  });

  it("goes to the end after the last page", () => {
    expect(dropSlot(grid, 400, 200)).toEqual({ beforeKey: null, anchor: "d", side: "after" });
  });

  it("uses the nearest row in the gap between rows", () => {
    expect(dropSlot(grid, 10, 128)?.anchor).toBe("a");
    expect(dropSlot(grid, 10, 145)?.anchor).toBe("d");
  });

  it("uses the upper and lower halves in a vertical list", () => {
    const column = [box("a", 0, 0), box("b", 0, 1)];
    expect(dropSlot(column, 40, 100, true)).toEqual({ beforeKey: "b", anchor: "a", side: "after" });
    expect(dropSlot(column, 40, 160, true)).toEqual({ beforeKey: "b", anchor: "b", side: "before" });
  });

  it("has no slot without thumbnails", () => {
    expect(dropSlot([], 0, 0)).toBeNull();
  });
});

describe("firstStill", () => {
  const order = ["a", "b", "c", "d"];
  it("skips pages that are moving", () => {
    expect(firstStill(order, "b", new Set(["b", "c"]))).toBe("d");
    expect(firstStill(order, "c", new Set(["c", "d"]))).toBeNull();
    expect(firstStill(order, "a", new Set(["c"]))).toBe("a");
    expect(firstStill(order, null, new Set())).toBeNull();
  });
});
