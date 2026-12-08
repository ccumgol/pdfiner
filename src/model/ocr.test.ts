import { describe, expect, it } from "vitest";
import { linesOnPage, setOcr } from "./ocr";

describe("linesOnPage", () => {
  it("turns picture shares into page points", () => {
    const [line] = linesOnPage([{ text: "예배", x: 0.1, y: 0.5, w: 0.5, h: 0.25 }], [0, 0, 600, 800]);
    expect(line).toEqual({ text: "예배", x: 60, y: 400, w: 300, h: 200 });
  });

  it("follows a page box that does not start at zero", () => {
    const [line] = linesOnPage([{ text: "a", x: 0, y: 0, w: 1, h: 1 }], [10, 20, 110, 220]);
    expect(line).toEqual({ text: "a", x: 10, y: 20, w: 100, h: 200 });
  });
});

describe("setOcr", () => {
  const pages = [{ key: "a" }, { key: "b" }];
  const line = { text: "a", x: 0, y: 0, w: 1, h: 1 };

  it("gives text only to the pages that were recognized", () => {
    const out = setOcr(pages, new Map([["b", [line]]]));
    expect(out[0]).toBe(pages[0]);
    expect(out[1]).toEqual({ key: "b", ocr: [line] });
  });

  it("leaves no empty list behind", () => {
    expect(setOcr(pages, new Map([["a", []]]))[0]).toEqual({ key: "a", ocr: undefined });
  });
});
