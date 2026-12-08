import { describe, expect, it } from "vitest";
import { newSignHereMark, signHereShape, SIGN_HERE_SIZE, SIGN_HERE_TEXT, TEXT_EM } from "./sign-here";

const page = { x: 0, y: 0, width: 612, height: 792 };

describe("Sign Here flag", () => {
  it("says Sign Here in English", () => {
    expect(SIGN_HERE_TEXT).toBe("Sign Here");
  });

  it("is placed with its shown top-left corner where the page was clicked", () => {
    const m = newSignHereMark("s1", { x: 100, y: 200 }, page);
    expect(m).toEqual({ id: "s1", kind: "signhere", rect: { x: 100, y: 200, ...SIGN_HERE_SIZE } });
  });

  it("stands upright on a turned page and stays on the paper", () => {
    const m = newSignHereMark("s2", { x: 600, y: 10 }, page, 90);
    expect(m.turn).toBe(90);
    // Sideways: page-space width is the shown height.
    expect(m.rect.width).toBe(SIGN_HERE_SIZE.height);
    expect(m.rect.height).toBe(SIGN_HERE_SIZE.width);
    expect(m.rect.x + m.rect.width).toBeLessThanOrEqual(612);
    expect(m.rect.y).toBeGreaterThanOrEqual(0);
  });

  it("draws a flag pointing right with the text inside the body", () => {
    const s = signHereShape({ width: 120, height: 30 });
    expect(s.outline[0]).toEqual({ x: 0, y: 0 });
    const tip = s.outline.reduce((a, b) => (b.x > a.x ? b : a));
    expect(tip).toEqual({ x: 120, y: 15 });
    expect(s.fontSize).toBeGreaterThan(0);
    expect(s.textX + s.fontSize * TEXT_EM).toBeLessThan(120 - 15);
    expect(s.baseline).toBeGreaterThan(15);
    expect(s.baseline).toBeLessThan(30);
  });
});
