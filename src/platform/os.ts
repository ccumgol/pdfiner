// Where the UI runs: the desktop app (macOS, Windows), the Android app, or a
// plain browser (development and browser-based E2E tests). Desktop-only parts
// (windows, the menu bar, AI app link, updates, scanner, text recognition,
// Google Fonts, default app) check `isDesktopApp`; Android has its own way to
// save and share files (src-tauri/src/picker).
import { isTauri } from "@tauri-apps/api/core";

export type AppKind = "desktop" | "android" | "browser";

export function appKind(userAgent: string, inTauri: boolean): AppKind {
  if (!inTauri) return "browser";
  return /\bAndroid\b/.test(userAgent) ? "android" : "desktop";
}

const kind = appKind(typeof navigator === "undefined" ? "" : navigator.userAgent, isTauri());

/** The PDFiner app on macOS or Windows. */
export const isDesktopApp = kind === "desktop";

/** The PDFiner app on an Android phone or tablet. */
export const isAndroidApp = kind === "android";

/**
 * How a saved file or folder is named to the user. On Android the path is the
 * app's own copy in its cache folder, so only the name the user chose is shown.
 */
export function pathShownOn(on: AppKind, path: string): string {
  if (on !== "android") return path;
  return path.split("/").filter(Boolean).pop() ?? path;
}

/** `pathShownOn` for where the UI runs now. */
export const shownPath = (path: string) => pathShownOn(kind, path);

/** Button names for a yes/no dialog. Android's dialog says Yes and No in English whatever
 *  the language, so there the app names them; elsewhere the system's own names stay. */
export function dialogLabelsOn(on: AppKind, yes: string, no: string): { okLabel?: string; cancelLabel?: string } {
  return on === "android" ? { okLabel: yes, cancelLabel: no } : {};
}

export const dialogLabels = (yes: string, no: string) => dialogLabelsOn(kind, yes, no);

/** Same as in narrow.css: a narrow window, or a phone held sideways. There the page list is a drawer over the pages. */
const NARROW_QUERY = "(max-width: 720px), (pointer: coarse) and (max-height: 500px)";
export const isNarrowScreen = () => typeof matchMedia !== "undefined" && matchMedia(NARROW_QUERY).matches;
