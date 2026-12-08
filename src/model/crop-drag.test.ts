import { describe, expect, it } from "vitest";
import { MIN_CROP_PT } from "./crop";
import { dragRect } from "./crop-drag";

const PAGE = { width: 612, height: 792 };
const START = { x: 100, y: 100, width: 300, height: 400 };

describe("dragRect", () => {
  it("moves the whole frame but keeps it on the page", () => {
    expect(dragRect(START, "move", 20, -30, PAGE)).toEqual({ ...START, x: 120, y: 70 });
    expect(dragRect(START, "move", 1000, 0, PAGE).x).toBe(612 - 300);
  });

  it("resizes from a corner handle", () => {
    expect(dragRect(START, "se", 50, 60, PAGE)).toEqual({ x: 100, y: 100, width: 350, height: 460 });
    expect(dragRect(START, "nw", -50, -60, PAGE)).toEqual({ x: 50, y: 40, width: 350, height: 460 });
  });

  it("only changes one axis from an edge handle", () => {
    expect(dragRect(START, "e", 40, 99, PAGE)).toEqual({ ...START, width: 340 });
    expect(dragRect(START, "n", 99, 40, PAGE)).toEqual({ ...START, y: 140, height: 360 });
  });

  it("never collapses below the minimum or crosses the opposite edge", () => {
    const r = dragRect(START, "w", 1000, 0, PAGE);
    expect(r.width).toBe(MIN_CROP_PT);
    expect(r.x + r.width).toBe(400);
  });

  it("stops at the page edge", () => {
    expect(dragRect(START, "s", 0, 1000, PAGE).height).toBe(792 - 100);
    expect(dragRect(START, "w", -1000, 0, PAGE).x).toBe(0);
  });
});
