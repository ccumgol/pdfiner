import { describe, expect, it } from "vitest";
import { matchFonts } from "./GoogleFontDialog";

const fonts = [
  { family: "Noto Sans KR", category: "Sans Serif", korean: true, popularity: 1, weights: [400] },
  { family: "Roboto", category: "Sans Serif", korean: false, popularity: 2, weights: [400] },
  { family: "Nanum Pen Script", category: "Handwriting", korean: true, popularity: 3, weights: [400] },
];

describe("Google Fonts search", () => {
  it("keeps Korean families when asked and matches every typed word", () => {
    expect(matchFonts(fonts, "", true).map((f) => f.family)).toEqual(["Noto Sans KR", "Nanum Pen Script"]);
    expect(matchFonts(fonts, "pen nanum", false).map((f) => f.family)).toEqual(["Nanum Pen Script"]);
    expect(matchFonts(fonts, "ROBO", false)).toHaveLength(1);
    expect(matchFonts(fonts, "robo", true)).toHaveLength(0);
  });
});
