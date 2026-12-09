import { describe, expect, it } from "vitest";
import { draftMark, DEFAULT_STYLE, isUsable, keepsAspect, newBadgeMark, newCalloutMark, nextBadgeNumber } from "./mark-draft";
import { markBounds, moveMark, resizeMark } from "./mark-geometry";
import type { CalloutMark, Mark } from "./marks";
import { blur, paperColor, pixelate } from "./pixels";
import { bendPoint, bendThrough, bigArrowOutline, brushOutline, calloutLine, elbowPoints, penLook } from "./shapes";

const page = { x: 0, y: 0, width: 600, height: 800 };

describe("drawn shapes", () => {
  it("makes a bold arrow that ends at its tip and starts pointed", () => {
    const pts = bigArrowOutline({ x: 0, y: 0 }, { x: 100, y: 0 }, 4);
    expect(pts).toContainEqual({ x: 100, y: 0 });
    // The tail is a point: both sides start on the line.
    expect(pts[0].y).toBeCloseTo(0);
    expect(pts[pts.length - 1].y).toBeCloseTo(0);
    expect(Math.max(...pts.map((p) => p.y))).toBeGreaterThan(5);
  });

  it("bows a bent bold arrow through its bend handle and still ends at the tip", () => {
    const [from, to] = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    const pts = bigArrowOutline(from, to, 4, 30);
    expect(pts).toContainEqual(to);
    // The body's middle sits near the handle, 30pt off the straight line.
    const handle = bendPoint(from, to, 30);
    expect(handle).toEqual({ x: 50, y: 30 });
    const near = pts.filter((p) => Math.abs(p.x - 50) < 8);
    expect(Math.max(...near.map((p) => p.y))).toBeGreaterThan(25);
  });

  it("reads the bend back from a dragged handle, and keeps it when stretched", () => {
    const [from, to] = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    expect(bendThrough(from, to, { x: 50, y: -20 })).toBeCloseTo(-20);
    const m: Mark = { id: "a", kind: "bigarrow", from, to, color: [1, 0, 0], width: 4, bend: 20 };
    const b = markBounds(m);
    expect(b.height).toBeCloseTo(20);
    const r = resizeMark(m, { ...b, width: b.width * 2, height: b.height * 2 });
    expect(r.kind === "bigarrow" && r.bend).toBeCloseTo(40);
  });

  it("bends the elbow arrow across first", () => {
    expect(elbowPoints({ x: 0, y: 0 }, { x: 50, y: 80 })[1]).toEqual({ x: 50, y: 0 });
  });

  it("tapers a brush stroke to points at both ends", () => {
    const outline = brushOutline([{ x: 0, y: 0 }, { x: 100, y: 0 }], 10);
    const widthAt = (x: number) => {
      const ys = outline.filter((p) => Math.abs(p.x - x) < 0.01).map((p) => p.y);
      return Math.max(...ys) - Math.min(...ys);
    };
    expect(widthAt(50)).toBeCloseTo(10);
    expect(widthAt(0)).toBeLessThan(3);
    expect(widthAt(100)).toBeLessThan(3);
  });

  it("gives each pen kind its look", () => {
    expect(penLook("marker", 2)).toEqual({ width: 6, opacity: 0.4, multiply: true });
    expect(penLook(undefined, 2)).toEqual({ width: 2, opacity: 1, multiply: false });
  });

  it("draws the callout line to the box edge, none when the anchor is inside", () => {
    const rect = { x: 100, y: 100, width: 50, height: 20 };
    expect(calloutLine(rect, { x: 80, y: 150 })).toEqual([{ x: 80, y: 150 }, { x: 100, y: 120 }]);
    expect(calloutLine(rect, { x: 120, y: 110 })).toBeNull();
  });
});

describe("new marks from the mouse", () => {
  it("draws a rounded box as a rectangle with a radius", () => {
    const m = draftMark("roundrect", "r", { x: 0, y: 0 }, { x: 40, y: 30 }, DEFAULT_STYLE);
    expect(m).toMatchObject({ kind: "rect", radius: 8 });
  });

  it("draws the magnifier from its centre out", () => {
    const m = draftMark("magnifier", "g", { x: 100, y: 100 }, { x: 130, y: 140 }, DEFAULT_STYLE);
    expect(markBounds(m)).toEqual({ x: 50, y: 50, width: 100, height: 100 });
    expect(keepsAspect(m)).toBe(true);
  });

  it("keeps the pen kind only when it is not the plain pen", () => {
    const plain = draftMark("ink", "i", { x: 0, y: 0 }, { x: 9, y: 9 }, DEFAULT_STYLE, [{ x: 0, y: 0 }, { x: 9, y: 9 }]);
    const brush = draftMark("ink", "i", { x: 0, y: 0 }, { x: 9, y: 9 }, { ...DEFAULT_STYLE, pen: "brush" }, [{ x: 0, y: 0 }, { x: 9, y: 9 }]);
    expect(plain).not.toHaveProperty("pen");
    expect(brush).toMatchObject({ pen: "brush" });
  });

  it("treats a tiny bold arrow as a stray click", () => {
    expect(isUsable(draftMark("bigarrow", "a", { x: 0, y: 0 }, { x: 1, y: 1 }, DEFAULT_STYLE))).toBe(false);
  });

  it("numbers badges after the largest on the page", () => {
    const marks: Mark[] = [newBadgeMark("a", { x: 0, y: 0 }, DEFAULT_STYLE, 1), newBadgeMark("b", { x: 0, y: 0 }, DEFAULT_STYLE, 4)];
    expect(nextBadgeNumber([])).toBe(1);
    expect(nextBadgeNumber(marks)).toBe(5);
  });

  it("puts a callout box where the drag ended, or up and right after a click", () => {
    const dragged = newCalloutMark("c", { x: 100, y: 300 }, { x: 250, y: 200 }, DEFAULT_STYLE, page);
    expect(dragged.rect.x).toBe(250);
    expect(dragged.rect.y).toBe(200);
    const clicked = newCalloutMark("c", { x: 100, y: 300 }, { x: 101, y: 300 }, DEFAULT_STYLE, page);
    expect(clicked.rect.x).toBe(130);
    expect(clicked.rect.y).toBe(240);
  });

  it("moves and stretches a callout together with its anchor", () => {
    const c: CalloutMark = { id: "c", kind: "callout", rect: { x: 100, y: 100, width: 100, height: 20 }, anchor: { x: 0, y: 200 }, text: "", size: 12, color: [0, 0, 0] };
    expect(moveMark(c, 10, 5)).toMatchObject({ rect: { x: 110, y: 105 }, anchor: { x: 10, y: 205 } });
    const big = resizeMark(c, { x: 0, y: 100, width: 400, height: 200 }) as CalloutMark;
    expect(big.anchor).toEqual({ x: 0, y: 300 });
    expect(big.rect).toEqual({ x: 200, y: 100, width: 200, height: 40 });
  });
});

describe("pixels", () => {
  const gradient = { data: Uint8Array.from({ length: 4 * 4 * 3 }, (_, i) => (i % 3 === 0 ? (Math.floor(i / 3) % 4) * 60 : 0)), width: 4, height: 4, channels: 3 };

  it("pixelates blocks to their average colour", () => {
    const out = pixelate(gradient, 2);
    // Red in the first block of each row: (0 + 60) / 2 = 30.
    expect(out[0]).toBe(30);
    expect(out[3]).toBe(30);
    expect(out[6]).toBe(150);
  });

  it("blurs without changing a flat picture", () => {
    const flat = { data: new Uint8Array(5 * 5 * 3).fill(120), width: 5, height: 5, channels: 3 };
    expect([...blur(flat, 3)].every((v) => v === 120)).toBe(true);
  });

  it("reads the paper colour from the strip around an area, ignoring a line of ink", () => {
    const w = 20;
    const data = new Uint8Array(w * w * 3).fill(230);
    // A dark text line crossing the strip on one row.
    for (let x = 0; x < w; x++) data.set([0, 0, 0], (10 * w + x) * 3);
    const [r] = paperColor({ data, width: w, height: w, channels: 3 }, { x: 5, y: 5, width: 10, height: 10 });
    expect(Math.round(r * 255)).toBe(230);
  });
});
