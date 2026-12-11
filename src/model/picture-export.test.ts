import { describe, expect, it } from "vitest";
import { pictureFileNames, scopeIndices } from "./picture-export";

describe("pictureFileNames", () => {
  it("pads page numbers to the page count so files sort in order", () => {
    expect(pictureFileNames("주보", [1, 12], 120, "png")).toEqual(["주보_p001.png", "주보_p012.png"]);
  });

  it("uses .jpg for JPEG and no padding for short documents", () => {
    expect(pictureFileNames("a", [3], 5, "jpeg")).toEqual(["a_p3.jpg"]);
  });
});

describe("scopeIndices", () => {
  const keys = ["a", "b", "c"];
  it("covers all, the selected or the current page", () => {
    expect(scopeIndices("all", keys, new Set(), null)).toEqual([0, 1, 2]);
    expect(scopeIndices("selected", keys, new Set(["c", "a"]), null)).toEqual([0, 2]);
    expect(scopeIndices("current", keys, new Set(), "b")).toEqual([1]);
    expect(scopeIndices("current", keys, new Set(), null)).toEqual([]);
  });
});
