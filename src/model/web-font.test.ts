import { describe, expect, it } from "vitest";
import { parseWebFont, webFontKey } from "./web-font";

describe("web font keys", () => {
  it("keeps the regular weight as the bare family name", () => {
    expect(webFontKey("Noto Sans KR", 400)).toBe("Noto Sans KR");
    expect(parseWebFont("Noto Sans KR")).toEqual({ family: "Noto Sans KR", weight: 400 });
  });

  it("adds other weights after a colon and reads them back", () => {
    expect(webFontKey("Noto Sans KR", 700)).toBe("Noto Sans KR:700");
    expect(parseWebFont("Noto Sans KR:700")).toEqual({ family: "Noto Sans KR", weight: 700 });
  });

  it("treats weights Google does not offer as regular", () => {
    expect(webFontKey("Roboto", 450)).toBe("Roboto");
    expect(parseWebFont("Roboto:950")).toEqual({ family: "Roboto", weight: 400 });
  });
});
