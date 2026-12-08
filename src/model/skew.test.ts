import { describe, expect, it } from "vitest";
import type { PageRef } from "./pages";
import { clampSkew, formatSkew, MAX_SKEW_DEG, setSkews } from "./skew";

const page = (key: string, skew?: number): PageRef => ({ key, docId: 1, srcIndex: 0, rotation: 0, width: 612, height: 792, skew });

describe("clampSkew", () => {
  it("rounds away float drift from repeated 0.1 steps", () => {
    expect(clampSkew(0.1 + 0.2)).toBe(0.3);
  });

  it("limits the angle and rejects non-numbers", () => {
    expect(clampSkew(99)).toBe(MAX_SKEW_DEG);
    expect(clampSkew(Number.NaN)).toBe(0);
    expect(Object.is(clampSkew(-0.001), 0)).toBe(true);
  });
});

describe("setSkews", () => {
  it("sets, clears and leaves pages alone", () => {
    const pages = [page("a"), page("b", 1), page("c", 2)];
    const out = setSkews(pages, new Map([["a", -0.5], ["b", 0]]));
    expect(out[0].skew).toBe(-0.5);
    expect(out[1].skew).toBeUndefined();
    expect(out[2]).toBe(pages[2]);
  });

  it("keeps the same object when nothing changes", () => {
    const pages = [page("a", 1)];
    expect(setSkews(pages, new Map([["a", 1]]))[0]).toBe(pages[0]);
  });
});

describe("formatSkew", () => {
  it("shows a sign and two decimals", () => {
    expect(formatSkew(0.4)).toBe("+0.40°");
    expect(formatSkew(-1.2)).toBe("−1.20°");
    expect(formatSkew(0)).toBe("0.00°");
  });
});
