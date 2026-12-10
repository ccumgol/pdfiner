import { describe, expect, it } from "vitest";
import { charsOf, fontLabel, keepsFont, keptTextArray, latinCodes, missingChars, parseToUnicode } from "./font-reuse";

const CMAP = `/CIDInit /ProcSet findresource begin
2 beginbfchar
<0003> <0020>
<0f2a> <D569>
endbfchar
2 beginbfrange
<0010> <0012> <0030>
<0020> <0021> [<0041> <00660069>]
endbfrange
endcmap`;

describe("reading ToUnicode maps", () => {
  it("reads single codes, consecutive ranges and listed ranges", () => {
    const codes = parseToUnicode(CMAP);
    expect(codes.get(" ")).toBe("0003");
    expect(codes.get("합")).toBe("0f2a");
    expect(["0", "1", "2"].map((c) => codes.get(c))).toEqual(["0010", "0011", "0012"]);
    expect(codes.get("A")).toBe("0020");
  });

  it("skips ligatures, which are not one character", () => {
    expect(charsOf(parseToUnicode(CMAP))).not.toContain("f");
    expect(parseToUnicode(CMAP).size).toBe(6);
  });

  it("ignores ranges too wide to be real", () => {
    expect(parseToUnicode("beginbfrange\n<0000> <ffffff> <0041>\nendbfrange").size).toBe(0);
  });

  it("writes spaces with the no-break space's code when the font maps no plain space", () => {
    expect(parseToUnicode("beginbfchar\n<0003> <00A0>\nendbfchar").get(" ")).toBe("0003");
  });

  it("reads one-byte codes of simple fonts", () => {
    expect(parseToUnicode("beginbfchar\n<41> <0041>\nendbfchar").get("A")).toBe("41");
  });
});

describe("deciding whether a line keeps its font", () => {
  const originalFont = { name: "ABCDEF+Gulim", chars: "합계 0123" };

  it("keeps the font when every character is there", () => {
    expect(keepsFont({ text: "계합 3210", originalFont })).toBe(true);
  });

  it("lists the missing characters, but not a missing space", () => {
    expect(missingChars("합계 5원", { name: "x", chars: "합계" })).toEqual(["5", "원"]);
    expect(keepsFont({ text: "합계 금액", originalFont })).toBe(false);
  });

  it("follows the person's choice", () => {
    expect(keepsFont({ text: "합계", originalFont, keepFont: false })).toBe(false);
    expect(keepsFont({ text: "합계" })).toBe(false);
  });
});

describe("writing with the font's codes", () => {
  it("writes runs of codes, and a gap for a space the font lacks", () => {
    const codes = new Map([["A", "0001"], ["B", "0002"]]);
    expect(keptTextArray("AB BA", codes)).toBe("[<00010002> -250 <00020001>]");
    expect(keptTextArray("AC", codes)).toBeNull();
  });

  it("writes Latin text in one-byte codes for fonts the reader supplies", () => {
    expect(keptTextArray("Aé", latinCodes())).toBe("[<41e9>]");
  });
});

describe("naming fonts", () => {
  it("drops the tag of a cut-down font", () => {
    expect(fontLabel("ABCDEF+MalgunGothic")).toBe("MalgunGothic");
    expect(fontLabel("Helvetica")).toBe("Helvetica");
  });
});
