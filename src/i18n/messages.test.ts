import { describe, expect, it } from "vitest";
import { detectLocale, en, ko, messagesFor, type Messages } from "./messages";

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

describe("wording on a phone or tablet", () => {
  const desktopWords = /mouse|computer|pointer|click|마우스|컴퓨터|Shift|Enter/i;
  const texts = (m: Messages) =>
    [
      m.empty,
      m.cropHint,
      m.signatureLocal,
      m.stampLocal,
      m.settingsTooltipsHint,
      m.settingsLanguages.auto,
      m.settingsLocal,
      m.placeMoveHint,
      m.outlineRename,
      m.unreadablePicture,
      ...Object.values(m.markHint),
    ].join("\n");

  it.each(["ko", "en"] as const)("speaks of the device, not a mouse or computer (%s)", (locale) => {
    expect(texts(messagesFor(locale, true))).not.toMatch(desktopWords);
  });

  it.each(["ko", "en"] as const)("keeps the desktop wording on a computer (%s)", (locale) => {
    expect(messagesFor(locale, false)).toBe(messagesFor(locale));
    expect(messagesFor(locale).signatureLocal).toMatch(/computer|컴퓨터/);
  });

  it("changes only the device words, keeping every other hint", () => {
    const onDevice = messagesFor("ko", true);
    expect(onDevice.markHint.rect).toBe(ko.markHint.rect);
    expect(onDevice.settingsLanguages.ko).toBe("한국어");
    expect(Object.keys(onDevice).sort()).toEqual(Object.keys(ko).sort());
  });
});

describe("signing on an upright phone", () => {
  it.each(["ko", "en"] as const)("suggests turning the phone sideways (%s)", (locale) => {
    expect(messagesFor(locale, true).signatureTurnHint).toMatch(/가로|sideways/);
  });
});
