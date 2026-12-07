import { describe, expect, it } from "vitest";
import { detectLocale, en, ko, messagesFor } from "./messages";

describe("detectLocale", () => {
  it("chooses Korean for ko tags", () => {
    expect(detectLocale(["ko-KR", "en-US"])).toBe("ko");
    expect(detectLocale(["en-US", "ko"])).toBe("ko");
  });

  it("falls back to English", () => {
    expect(detectLocale(["en-US"])).toBe("en");
    expect(detectLocale(["ja-JP"])).toBe("en");
    expect(detectLocale([])).toBe("en");
  });
});

describe("catalogs", () => {
  it("have the same keys", () => {
    expect(Object.keys(ko).sort()).toEqual(Object.keys(en).sort());
  });

  it("format plurals and parameters", () => {
    expect(messagesFor("en").pages(1)).toBe("1 page");
    expect(messagesFor("en").pages(3)).toBe("3 pages");
    expect(messagesFor("ko").pages(3)).toBe("3페이지");
    expect(messagesFor("ko").confirmOverwrite("주보.pdf")).toContain("주보.pdf");
  });
});
