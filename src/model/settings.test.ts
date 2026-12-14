import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, SETTINGS_KEY, storeSettings, type Settings } from "./settings";

const storage = (items: Record<string, string>) => ({ getItem: (k: string) => items[k] ?? null });

describe("settings", () => {
  it("starts with tooltips on, names off and the computer's language", () => {
    expect(loadSettings(storage({}))).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps the old Show Button Names choice", () => {
    expect(loadSettings(storage({ "pdfiner.showLabels": "on" })).labels).toBe(true);
  });

  it("reads back what was saved and ignores odd values", () => {
    const items: Record<string, string> = {};
    const saved: Settings = { labels: true, tooltips: false, language: "en", updates: false };
    storeSettings({ setItem: (k, v) => (items[k] = v) }, saved);
    expect(loadSettings(storage(items))).toEqual(saved);
    expect(loadSettings(storage({ [SETTINGS_KEY]: '{"tooltips":"no","language":"fr","updates":"yes"}' }))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(storage({ [SETTINGS_KEY]: "{broken" }))).toEqual(DEFAULT_SETTINGS);
  });
});
