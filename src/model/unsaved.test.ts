import { describe, expect, test } from "vitest";
import { pagesFromDoc, rotatePages } from "./pages";
import { isUnsaved } from "./unsaved";

const pages = pagesFromDoc(1, [{ index: 0, width: 100, height: 200 }, { index: 1, width: 100, height: 200 }]);
const first = new Set([pages[0].key]);

describe("isUnsaved", () => {
  test("a document as opened or saved has nothing to save", () => {
    expect(isUnsaved(pages, [...pages])).toBe(false);
  });

  test("an edited, reordered, added or deleted page has to be saved", () => {
    expect(isUnsaved(rotatePages(pages, first, 90), pages)).toBe(true);
    expect(isUnsaved([pages[1], pages[0]], pages)).toBe(true);
    expect(isUnsaved([pages[0]], pages)).toBe(true);
  });

  test("pages that were never in a file (a scan) have to be saved", () => {
    expect(isUnsaved(pages, [])).toBe(true);
  });

  test("an empty document asks nothing", () => {
    expect(isUnsaved([], pages)).toBe(false);
  });
});
