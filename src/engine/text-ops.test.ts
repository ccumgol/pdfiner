import { describe, expect, it } from "vitest";
import { makeScanPdf } from "../test/scan-fixtures";
import { EngineState, handlers } from "./handlers";
import { composePdf, openPdf } from "./pdf-ops";

const open = (bytes: Uint8Array) => {
  const state = new EngineState();
  const { docId } = handlers.open(state, { bytes });
  return (index = 0) => handlers.pageText(state, { docId, index }).lines;
};

describe("page text", () => {
  it("finds no text on a plain scan", () => {
    expect(open(makeScanPdf("jpeg", 0))()).toEqual([]);
  });

  it("reads text lines with their place on the page", () => {
    const line = { text: "Sunday service", x: 100, y: 200, w: 240, h: 20 };
    const withText = composePdf([{ doc: openPdf(makeScanPdf("jpeg", 0)), srcIndex: 0, rotation: 0, ocr: [line] }]);
    const [found] = open(withText)();
    expect(found.text).toBe("Sunday service");
    expect(found.x).toBeCloseTo(100, -1);
    expect(found.y + found.h / 2).toBeCloseTo(210, -1);
  });
});

describe("searching a page", () => {
  const searchOn = (bytes: Uint8Array, query: string) => {
    const state = new EngineState();
    const { docId } = handlers.open(state, { bytes });
    return handlers.search(state, { docId, index: 0, query });
  };

  it("finds the words in any case, with their place", () => {
    const line = { text: "Sunday service", x: 100, y: 200, w: 240, h: 20 };
    const bytes = composePdf([{ doc: openPdf(makeScanPdf("jpeg", 0)), srcIndex: 0, rotation: 0, ocr: [line] }]);
    const { hits, hasText } = searchOn(bytes, "SERVICE");
    expect(hasText).toBe(true);
    expect(hits).toHaveLength(1);
    expect(hits[0][0].x).toBeGreaterThan(180);
    expect(hits[0][0].y + hits[0][0].height / 2).toBeCloseTo(210, -1);
  });

  it("says when a page has no text to search", () => {
    expect(searchOn(makeScanPdf("jpeg", 0), "a")).toEqual({ hits: [], hasText: false });
  });
});
