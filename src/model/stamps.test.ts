import { describe, expect, it } from "vitest";
import { loadStamps, newStamp, renamed, storeStamps, stampName, whiteToAlpha, withoutStamp, withStamp } from "./stamps";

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
