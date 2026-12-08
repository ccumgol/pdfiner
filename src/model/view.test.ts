import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW, fitScale, loadView, spreadOf, spreads, storeView } from "./view";

describe("spreads", () => {
  it("shows one page at a time", () => {
    expect(spreads(3, false)).toEqual([[0], [1], [2]]);
  });

  it("pairs pages side by side, the last one alone", () => {
    expect(spreads(5, true)).toEqual([[0, 1], [2, 3], [4]]);
    expect(spreads(0, true)).toEqual([]);
  });

  it("finds the spread of a page", () => {
    expect(spreadOf(3, true)).toBe(1);
    expect(spreadOf(3, false)).toBe(3);
  });
});

describe("fitScale", () => {
  const letter = { width: 612, height: 792 };

  it("fits the page height in a wide window", () => {
    expect(fitScale([letter], { width: 2000, height: 792 }, "page", 0)).toBe(1);
  });

  it("fits the width when asked", () => {
    expect(fitScale([letter], { width: 1224, height: 400 }, "width", 0)).toBe(2);
  });

  it("puts two pages and the gap across the width", () => {
    expect(fitScale([letter, letter], { width: 1234, height: 5000 }, "width", 10)).toBe(1);
  });

  it("is zero before the view has a size", () => {
    expect(fitScale([letter], { width: 0, height: 0 }, "page", 0)).toBe(0);
  });
});

describe("loadView", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };

  it("remembers the last view", () => {
    const storage = memory();
    const view = { ...DEFAULT_VIEW, sidebar: false, twoUp: true };
    storeView(storage, view);
    expect(loadView(storage)).toEqual(view);
  });

  it("falls back to the default for missing or broken settings", () => {
    const storage = memory();
    expect(loadView(storage)).toEqual(DEFAULT_VIEW);
    storage.setItem("pdfiner.view", "{bad");
    expect(loadView(storage)).toEqual(DEFAULT_VIEW);
    storage.setItem("pdfiner.view", JSON.stringify({ fit: "huge" }));
    expect(loadView(storage)).toEqual(DEFAULT_VIEW);
  });
});
