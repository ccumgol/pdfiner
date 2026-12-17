import { describe, expect, it } from "vitest";
import { draftSignHere, loadSignHereSize, newSignHereMark, storeSignHereSize, signHereShape, SIGN_HERE_SIZE, SIGN_HERE_TEXT, TEXT_EM } from "./sign-here";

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

describe("the size of a Sign Here flag", () => {
  const size = { width: 80, height: 20 };
  it("is the last used one for a click", () => {
    expect(draftSignHere("s", { x: 50, y: 50 }, { x: 52, y: 51 }, page, 0, size).rect).toEqual({ x: 50, y: 50, ...size });
  });
  it("follows the drag and keeps the shape of the flag", () => {
    const { rect } = draftSignHere("s", { x: 50, y: 50 }, { x: 250, y: 60 }, page, 0, size);
    expect(rect).toEqual({ x: 50, y: 50, width: 200, height: 50 });
  });
  it("follows the drag on a turned page", () => {
    const { rect } = draftSignHere("s", { x: 100, y: 400 }, { x: 110, y: 200 }, page, 90, size);
    expect(rect.height).toBe(200);
    expect(rect.width).toBe(50);
    expect(rect.y + rect.height).toBe(400);
  });
  it("is kept for the next flag", () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    expect(loadSignHereSize(storage)).toEqual(SIGN_HERE_SIZE);
    storeSignHereSize(storage, { id: "s", kind: "signhere", turn: 90, rect: { x: 0, y: 0, width: 50, height: 200 } });
    expect(loadSignHereSize(storage)).toEqual({ width: 200, height: 50 });
  });
});
