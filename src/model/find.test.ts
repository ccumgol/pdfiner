import { describe, expect, it } from "vitest";
import { ALL_SHOWN } from "./annots-shown";
import { firstHit, hitsOn, stepHit, type Hit } from "./find";
import type { FieldInfo } from "./forms";
import type { Mark } from "./marks";
import type { PageRef } from "./pages";

const page = (extra: Partial<PageRef> = {}): PageRef => ({ key: "p", docId: 1, srcIndex: 0, rotation: 0, width: 600, height: 800, ...extra });
const rect = (x: number, y: number, width = 50, height = 12) => ({ x, y, width, height });
const text: Mark = { id: "t", kind: "text", rect: rect(10, 300), text: "Hong Gildong", size: 12, color: [0, 0, 0] };
const at = (hits: readonly Hit[]) => hits.map((h) => h.areas[0]);

describe("hitsOn", () => {
  it("joins page text, recognized text and text boxes, top to bottom, in any case", () => {
    const ocr = [{ text: "ab HONG cd", x: 100, y: 200, w: 100, h: 10 }];
    const hits = hitsOn(page({ marks: [text], ocr }), "hong", [[rect(10, 400)]], [], ALL_SHOWN);
    expect(at(hits)).toEqual([{ x: 130, y: 200, width: 40, height: 10 }, rect(10, 300), rect(10, 400)]);
  });

  it("finds every place in a recognized line, but none twice that the page text has too", () => {
    const ocr = [{ text: "가나 가나", x: 0, y: 0, w: 100, h: 10 }];
    expect(hitsOn(page({ ocr }), "가나", [], [], ALL_SHOWN)).toHaveLength(2);
    expect(hitsOn(page({ ocr }), "가나", [[rect(0, 0, 40, 10)]], [], ALL_SHOWN)).toHaveLength(2);
  });

  it("leaves out text that is covered, cropped away, or in hidden annotations", () => {
    const own = [[rect(10, 100)], [rect(10, 500)]];
    const whiteout: Mark = { id: "w", kind: "whiteout", rect: rect(0, 90, 200, 40) };
    expect(at(hitsOn(page({ marks: [whiteout] }), "x", own, [], ALL_SHOWN))).toEqual([rect(10, 500)]);
    expect(at(hitsOn(page({ crop: rect(0, 0, 600, 300) }), "x", own, [], ALL_SHOWN))).toEqual([rect(10, 100)]);
    expect(hitsOn(page({ marks: [text] }), "hong", [], [], { annots: false, signed: true })).toEqual([]);
    expect(hitsOn(page({ marks: [{ ...text, filled: true }] }), "hong", [], [], { annots: false, signed: true })).toHaveLength(1);
  });

  it("finds rewritten text instead of the old line", () => {
    const edit = { ...text, kind: "edittext", rect: rect(10, 100), baseline: 110, original: "Old", serif: false, paper: [1, 1, 1], cover: false } as Mark;
    expect(hitsOn(page({ marks: [edit] }), "old", [[rect(12, 100, 20)]], [], ALL_SHOWN)).toEqual([]);
    expect(hitsOn(page({ marks: [edit] }), "hong", [], [], ALL_SHOWN)).toHaveLength(1);
  });

  it("uses what is typed in a form field, not what the file had there", () => {
    const field = { page: 0, name: "name", kind: "text", rect: rect(10, 50, 200, 20), value: "Old" } as unknown as FieldInfo;
    const filled = page({ fields: { name: "Hong" } });
    expect(hitsOn(filled, "old", [[rect(12, 52)]], [field], ALL_SHOWN)).toEqual([]);
    expect(at(hitsOn(filled, "hong", [], [field], ALL_SHOWN))).toEqual([field.rect]);
  });

  it("follows the straightening of the page", () => {
    const [hit] = at(hitsOn(page({ skew: 90 }), "x", [[rect(290, 100, 20, 10)]], [], ALL_SHOWN));
    expect(hit.x + hit.width / 2).toBeCloseTo(300 + 295);
    expect(hit.y + hit.height / 2).toBeCloseTo(400);
  });
});

describe("going through the hits", () => {
  const hits: Hit[] = ["a", "a", "c"].map((pageKey) => ({ pageKey, areas: [rect(0, 0)] }));
  it("starts at the page in view and goes round", () => {
    expect(firstHit(hits, ["a", "b", "c"], "b")).toBe(2);
    expect(firstHit(hits.slice(0, 2), ["a", "b", "c"], "c")).toBe(0);
    expect([stepHit(2, 3, 1), stepHit(0, 3, -1), stepHit(0, 0, 1)]).toEqual([0, 2, 0]);
  });
});
