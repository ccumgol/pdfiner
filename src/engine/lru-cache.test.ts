import { describe, expect, it } from "vitest";
import { LruCache } from "./lru-cache";

describe("LruCache", () => {
  it("evicts the least recently used value when full", () => {
    const evicted: string[] = [];
    const cache = new LruCache<string>(2, (v) => evicted.push(v));
    cache.set("a", "A");
    cache.set("b", "B");
    cache.get("a"); // a is now newer than b
    cache.set("c", "C");
    expect(evicted).toEqual(["B"]);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe("A");
    expect(cache.size).toBe(2);
  });

  it("releases the old value when a key is overwritten", () => {
    const evicted: string[] = [];
    const cache = new LruCache<string>(3, (v) => evicted.push(v));
    cache.set("a", "A1");
    cache.set("a", "A2");
    expect(evicted).toEqual(["A1"]);
    expect(cache.get("a")).toBe("A2");
  });

  it("releases everything on clear", () => {
    const evicted: string[] = [];
    const cache = new LruCache<string>(3, (v) => evicted.push(v));
    cache.set("a", "A");
    cache.set("b", "B");
    cache.clear();
    expect(evicted).toEqual(["A", "B"]);
    expect(cache.size).toBe(0);
  });

  it("rejects a non-positive size", () => {
    expect(() => new LruCache(0)).toThrow(RangeError);
  });
});
