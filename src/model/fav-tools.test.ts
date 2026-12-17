import { describe, expect, it } from "vitest";
import { FAV_TOOLS_KEY, loadFavTools, storeFavTools, toggleFav } from "./fav-tools";

const memory = (start: Record<string, string> = {}) => {
  const data = new Map(Object.entries(start));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const KNOWN = ["text", "rect", "signature"] as const;

describe("favourite tools", () => {
  it("are added at the end and taken out again", () => {
    expect(toggleFav(["text"], "rect")).toEqual(["text", "rect"]);
    expect(toggleFav(["text", "rect"], "text")).toEqual(["rect"]);
  });
  it("are kept in their order", () => {
    const storage = memory();
    expect(storeFavTools(storage, ["signature", "text"])).toBe(true);
    expect(loadFavTools(storage, KNOWN)).toEqual(["signature", "text"]);
  });
  it("skip unknown and repeated entries", () => {
    expect(loadFavTools(memory({ [FAV_TOOLS_KEY]: '["text","laser","text",3]' }), KNOWN)).toEqual(["text"]);
    expect(loadFavTools(memory({ [FAV_TOOLS_KEY]: "{" }), KNOWN)).toEqual([]);
  });
});
