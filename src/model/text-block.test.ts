import { describe, expect, it } from "vitest";
import type { EditTextMark } from "./marks";
import { applyBlock, blockText, linesBetween, lineStep } from "./text-block";
import type { PageLines, TextLine } from "./text-edit";

const line = (text: string, k: number): TextLine => ({
  text,
  rect: { x: 50, y: 100 + k * 20, width: 200, height: 14 },
  baseline: 111 + k * 20,
  size: 12,
  serif: false,
});
const lines = [line("one", 0), line("two", 1), line("three", 2), line("four", 3)];
const found: PageLines = { lines, scan: false };
let n = 0;
const input = (picked: TextLine[], text: string) => ({ lines: picked, text, found, paper: [1, 1, 1] as const, newId: () => `m${++n}` });
const edits = (marks: ReturnType<typeof applyBlock>) => marks.filter((m): m is EditTextMark => m.kind === "edittext");

describe("rewriting several lines", () => {
  it("takes the lines between two pressed ones, in either order", () => {
    expect(linesBetween(lines, lines[2], lines[1]).map((l) => l.text)).toEqual(["two", "three"]);
    expect(lineStep(lines.slice(0, 3))).toBe(20);
  });

  it("puts each row back on its line and leaves unchanged lines alone", () => {
    const out = edits(applyBlock([], input(lines.slice(0, 3), "one\nTWO\nthree")));
    expect(out.map((m) => [m.text, m.original])).toEqual([["TWO", "two"]]);
  });

  it("adds rows past the last line below it, and empties lines without a row", () => {
    const longer = edits(applyBlock([], input(lines.slice(0, 2), "one\ntwo\nnew line")));
    expect(longer).toHaveLength(1);
    expect(longer[0]).toMatchObject({ text: "new line", original: "", baseline: 151, addedLine: true, cover: false });
    const shorter = edits(applyBlock([], input(lines.slice(0, 3), "only")));
    expect(shorter.map((m) => [m.original, m.text])).toEqual([["one", "only"], ["two", ""], ["three", ""]]);
  });

  it("reads and updates edits already made on the lines", () => {
    const first = applyBlock([], input(lines.slice(0, 2), "ONE\ntwo"));
    expect(blockText(lines.slice(0, 2), first)).toBe("ONE\ntwo");
    const again = edits(applyBlock(first, input(lines.slice(0, 2), "Uno\ntwo")));
    expect(again.map((m) => m.text)).toEqual(["Uno"]);
  });
});
