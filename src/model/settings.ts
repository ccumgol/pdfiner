// App settings kept on this computer (not in documents): how buttons and
// tooltips look, and the language. Every window reads the same copy.
export type LanguageChoice = "auto" | "ko" | "en";
export const LANGUAGES: readonly LanguageChoice[] = ["auto", "ko", "en"];

export type Settings = {
  /** Tool buttons show their names next to the icons. */
  readonly labels: boolean;
  /** Tooltips appear when the pointer rests on a button. */
  readonly tooltips: boolean;
  /** "auto" follows the computer's language. */
  readonly language: LanguageChoice;
  /** Look for a new version once a day (the Mac app). */
  readonly updates: boolean;
};

export const DEFAULT_SETTINGS: Settings = { labels: false, tooltips: true, language: "auto", updates: true };
export const SETTINGS_KEY = "pdfiner.settings";
/** Where "Show Button Names" was kept before the settings window existed. */
const OLD_LABELS_KEY = "pdfiner.showLabels";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** The saved settings; anything missing or unreadable takes its default. */
export function loadSettings(storage: Pick<Storage, "getItem">): Settings {
  let saved: unknown = null;
  try {
    saved = JSON.parse(storage.getItem(SETTINGS_KEY) ?? "null");
  } catch (err) {
    console.warn("saved settings are unreadable", err);
  }
  const s = isRecord(saved) ? saved : {};
  return {
    labels: typeof s.labels === "boolean" ? s.labels : storage.getItem(OLD_LABELS_KEY) === "on",
    tooltips: typeof s.tooltips === "boolean" ? s.tooltips : DEFAULT_SETTINGS.tooltips,
    language: LANGUAGES.find((l) => l === s.language) ?? DEFAULT_SETTINGS.language,
    updates: typeof s.updates === "boolean" ? s.updates : DEFAULT_SETTINGS.updates,
  };
}

/** Saves the settings; false when the computer refused (they still apply until the app closes). */
export function storeSettings(storage: Pick<Storage, "setItem">, settings: Settings): boolean {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch (err) {
    console.warn("settings could not be saved", err);
    return false;
  }
}
