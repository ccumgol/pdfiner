import { describe, expect, it } from "vitest";
import { appKind, dialogLabelsOn, pathShownOn } from "./os";

const PIXEL = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";

describe("appKind", () => {
  it("is android in the app on an Android device", () => {
    expect(appKind(PIXEL, true)).toBe("android");
  });

  it("is desktop in the app on macOS and Windows", () => {
    expect(appKind(MAC, true)).toBe("desktop");
    expect(appKind(WINDOWS, true)).toBe("desktop");
  });

  it("is browser outside the app, also on a phone", () => {
    expect(appKind(MAC, false)).toBe("browser");
    expect(appKind(PIXEL, false)).toBe("browser");
  });
});

describe("pathShownOn", () => {
  it("shows the whole path on desktop", () => {
    expect(pathShownOn("desktop", "/Users/me/Documents/a.pdf")).toBe("/Users/me/Documents/a.pdf");
  });

  it("shows only the last name on Android, where the path is the app's own copy", () => {
    expect(pathShownOn("android", "/data/user/0/app.pdfiner.android/cache/saving/1/a.pdf")).toBe("a.pdf");
    expect(pathShownOn("android", "/data/user/0/app.pdfiner.android/cache/output/2/Scans")).toBe("Scans");
  });
});

describe("dialogLabelsOn", () => {
  it("names the buttons on Android, where the system would say Yes and No in English", () => {
    expect(dialogLabelsOn("android", "예", "아니요")).toEqual({ okLabel: "예", cancelLabel: "아니요" });
  });

  it("leaves the buttons to the system on desktop and in a browser", () => {
    expect(dialogLabelsOn("desktop", "예", "아니요")).toEqual({});
    expect(dialogLabelsOn("browser", "예", "아니요")).toEqual({});
  });
});
