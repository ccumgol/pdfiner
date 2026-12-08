// How the document is looked at (not saved in the PDF). With the page
// sidebar the middle shows the pages themselves; without it, all thumbnails.
// The pages are fitted to the window, shown one screen at a time or
// scrolling, one or two side by side.

export type FitMode = "page" | "width";

export type ViewSettings = {
  /** Thumbnails in a side panel and the pages in the middle; else a thumbnail grid. */
  readonly sidebar: boolean;
  readonly fit: FitMode;
  readonly continuous: boolean;
  readonly twoUp: boolean;
};

export const DEFAULT_VIEW: ViewSettings = { sidebar: true, fit: "page", continuous: true, twoUp: false };

const VIEW_KEY = "pdfiner.view";

/** Page positions shown together: [0], [1], … or [0, 1], [2, 3], … */
export function spreads(count: number, twoUp: boolean): number[][] {
  const size = twoUp ? 2 : 1;
  const out: number[][] = [];
  for (let i = 0; i < count; i += size) {
    out.push(Array.from({ length: Math.min(size, count - i) }, (_, k) => i + k));
  }
  return out;
}

/** The spread holding page position `index` (0 when out of range). */
export function spreadOf(index: number, twoUp: boolean): number {
  return Math.max(0, twoUp ? Math.floor(index / 2) : index);
}

type Size = { readonly width: number; readonly height: number };

/**
 * CSS pixels per point that fit the pages of one spread (side by side,
 * `gap` pixels apart) into `view`: the full width, or the whole spread.
 */
export function fitScale(pages: readonly Size[], view: Size, fit: FitMode, gap: number): number {
  if (pages.length === 0 || view.width <= 0) return 0;
  const width = pages.reduce((sum, p) => sum + p.width, 0);
  const height = Math.max(...pages.map((p) => p.height));
  const room = view.width - gap * (pages.length - 1);
  const byWidth = Math.max(room, 0) / width;
  return fit === "width" || view.height <= 0 ? byWidth : Math.min(byWidth, view.height / height);
}

const isSettings = (v: unknown): v is ViewSettings => {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    (s.fit === "page" || s.fit === "width") &&
    [s.sidebar, s.continuous, s.twoUp].every((b) => typeof b === "boolean")
  );
};

/** The view used last time on this computer. */
export function loadView(storage: Pick<Storage, "getItem">): ViewSettings {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(VIEW_KEY) ?? "null");
    return isSettings(parsed) ? parsed : DEFAULT_VIEW;
  } catch (err) {
    console.warn("saved view settings are unreadable", err);
    return DEFAULT_VIEW;
  }
}

export function storeView(storage: Pick<Storage, "setItem">, view: ViewSettings): void {
  try {
    storage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch (err) {
    console.warn("cannot save view settings", err);
  }
}
