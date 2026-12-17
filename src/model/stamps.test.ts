import { describe, expect, it } from "vitest";
import { inkBounds, paperLevel, loadStamps, newStamp, renamed, storeStamps, stampName, whiteToAlpha, withoutStamp, withStamp } from "./stamps";

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const PNG = "data:image/png;base64,AAAA";

describe("stamps", () => {
  it("names a stamp after its file", () => {
    expect(stampName("Church Logo.png")).toBe("Church Logo");
    expect(stampName("  .png")).toBe("Stamp");
  });

  it("keeps the newest first and saves to this computer", () => {
    const store = memory();
    const a = newStamp("Logo", PNG, 2);
    const b = newStamp("Seal", PNG, 1);
    const list = withStamp(withStamp([], a), b);
    expect(storeStamps(store, list)).toBe(true);
    expect(loadStamps(store).map((s) => s.name)).toEqual(["Seal", "Logo"]);
    expect(withoutStamp(list, b.id).map((s) => s.name)).toEqual(["Logo"]);
  });

  it("renames without touching the original list", () => {
    const list = [newStamp("Logo", PNG, 2)];
    const next = renamed(list, list[0].id, "  New name ");
    expect(next[0].name).toBe("New name");
    expect(list[0].name).toBe("Logo");
    expect(renamed(list, list[0].id, "   ")[0].name).toBe("Logo");
  });

  it("skips broken entries and non-pictures", () => {
    const store = memory();
    store.setItem("pdfiner.stamps", JSON.stringify([{ id: "x", name: "a", dataUrl: "javascript:1", aspect: 1 }, 5]));
    expect(loadStamps(store)).toEqual([]);
    expect(storeStamps({ setItem: () => { throw new Error("full"); } }, [])).toBe(false);
  });

  it("makes near-white pixels see-through and leaves ink alone", () => {
    const px = new Uint8ClampedArray([255, 255, 255, 255, 250, 248, 252, 255, 20, 30, 120, 255, 200, 200, 200, 255]);
    const out = whiteToAlpha(px);
    expect([out[3], out[7], out[11]]).toEqual([0, 0, 255]);
    expect(out[15]).toBeGreaterThan(0);
    expect(out[15]).toBeLessThan(255);
    expect(px[3]).toBe(255); // input untouched
  });
});

/** A grey sheet `paper` light with one ink pixel at (2, 1). */
function photo(paper: number, width = 5, height = 4): Uint8ClampedArray {
  const px = new Uint8ClampedArray(width * height * 4).map((_, i) => (i % 4 === 3 ? 255 : paper));
  const at = (width + 2) * 4;
  return px.map((v, i) => (i >= at && i < at + 3 ? 20 : v));
}

describe("removing the background of a picture", () => {
  it("takes away the grey paper of a photo and keeps the ink", () => {
    const px = photo(190);
    const out = whiteToAlpha(px, paperLevel(px, 5, 4));
    expect(out[3]).toBe(0);
    expect(inkBounds(out, 5, 4)).toEqual({ x: 2, y: 1, width: 1, height: 1 });
  });
  it("removes more or less with the strength", () => {
    const px = photo(230);
    expect(paperLevel(px, 5, 4, 100)).toBeLessThan(paperLevel(px, 5, 4));
    expect(paperLevel(px, 5, 4, 0)).toBeGreaterThan(paperLevel(px, 5, 4));
  });
  it("does not take a dark logo for paper", () => {
    const px = photo(40);
    expect(inkBounds(whiteToAlpha(px, paperLevel(px, 5, 4)), 5, 4)).toEqual({ x: 0, y: 0, width: 5, height: 4 });
  });
  it("finds nothing in an empty sheet", () => {
    expect(inkBounds(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });
});
