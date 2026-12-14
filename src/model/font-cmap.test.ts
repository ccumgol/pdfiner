import { describe, expect, it } from "vitest";
import * as mupdf from "mupdf";
import gothicUrl from "../assets/fonts/NanumGothic.otf?inline";
import { FontFormatError, fontCoverage, lackedChars } from "./font-cmap";

const gothic = Uint8Array.from(atob(gothicUrl.split(",")[1]), (c) => c.charCodeAt(0));

describe("fontCoverage", () => {
  it("finds the letters Nanum Gothic has and lacks", () => {
    const coverage = fontCoverage(gothic);
    expect(lackedChars("안녕하세요 Hello 123", coverage)).toEqual([]);
    expect(lackedChars("가😀나🙂", coverage)).toEqual(["😀", "🙂"]);
  });

  it("agrees with the PDF engine's own font reading", () => {
    const coverage = fontCoverage(gothic);
    const font = new mupdf.Font("NanumGothic", gothic);
    const sample = "AZaz09가힣ㄱㅎ一丁、。①€₩→♥漢字ä😀͸";
    for (const ch of sample) {
      const engineHas = font.encodeCharacter(ch.codePointAt(0)!) !== 0;
      expect(lackedChars(ch, coverage).length === 0, ch).toBe(engineHas);
    }
  });

  it("ignores spaces and line breaks", () => {
    expect(lackedChars(" \n\t", [])).toEqual([]);
  });

  it("refuses data that is not a font", () => {
    expect(() => fontCoverage(new Uint8Array([1, 2, 3]))).toThrow(FontFormatError);
    expect(() => fontCoverage(new Uint8Array(64))).toThrow(FontFormatError);
  });
});
