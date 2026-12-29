// How the document is looked at (not saved in the PDF). With the page
// sidebar the middle shows the pages themselves; without it, all thumbnails.
// The pages are fitted to the window, shown one screen at a time or
// scrolling, one or two side by side.

import { clampThumb } from "./thumb-size";

export type FitMode = "page" | "width";
/** What the side panel shows: thumbnails, the table of contents, the marks, or page tags. */
export type PanelTab = "pages" | "outline" | "marks" | "tags";
export const PANEL_TABS: readonly PanelTab[] = ["pages", "outline", "marks", "tags"];

export type ViewSettings = {
  /** Thumbnails in a side panel and the pages in the middle; else a thumbnail grid. */
  readonly sidebar: boolean;
  readonly fit: FitMode;
  readonly continuous: boolean;
  readonly twoUp: boolean;
  /** Magnification on top of the fit: 1 is the fitted size. */
  readonly zoom: number;
  /** The side panel is open (with `sidebar`); closing it leaves more room for the pages. */
  readonly panel: boolean;
  readonly tab: PanelTab;
  /** Side panel width in CSS pixels (see clampPanelWidth). */
  readonly panelWidth: number;
  /** Thumbnail width in the side panel; as many as fit stand side by side. */
  readonly thumbPx: number;
  /** Thumbnail width where all thumbnails fill the window. */
  readonly gridThumbPx: number;
  /** The properties panel on the right is open. */
  readonly props: boolean;
};

/** The narrowest side panel: room for one column of thumbnails and the tab buttons. */
export const PANEL_MIN_PX = 168;
export const PANEL_MAX_PX = 900;
/** Room around a sidebar thumbnail: padding, the selection ring and the scroll bar. */
export const THUMB_INSET_PX = 48;
export const clampPanelWidth = (px: number) => Math.round(Math.max(PANEL_MIN_PX, Math.min(px, PANEL_MAX_PX)));

export const DEFAULT_VIEW: ViewSettings = {
  sidebar: true, fit: "page", continuous: true, twoUp: false, zoom: 1, panel: true, tab: "pages", panelWidth: 200,
  thumbPx: 152, gridThumbPx: 160, props: true,
};

/** Zoom steps that Zoom In and Zoom Out move between (shares of the fitted size). */
export const ZOOM_STEPS: readonly number[] = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
const ZOOM_MIN = ZOOM_STEPS[0];
const ZOOM_MAX = ZOOM_STEPS[ZOOM_STEPS.length - 1];
/** Steps closer than this count as the same, so rounding never skips one. */
const ZOOM_EPSILON = 0.001;

/** The next zoom step in `direction` (1 in, -1 out), staying within the steps. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  const next = direction > 0
    ? ZOOM_STEPS.find((z) => z > zoom + ZOOM_EPSILON)
    : [...ZOOM_STEPS].reverse().find((z) => z < zoom - ZOOM_EPSILON);
  return next ?? (direction > 0 ? ZOOM_MAX : ZOOM_MIN);
}

export const canZoom = (zoom: number, direction: 1 | -1) =>
  direction > 0 ? zoom < ZOOM_MAX - ZOOM_EPSILON : zoom > ZOOM_MIN + ZOOM_EPSILON;

/** How fast the wheel zooms: the size changes by about a fifth per notch of a mouse wheel (100 pixels). */
const WHEEL_ZOOM_PER_PX = 0.002;
/** One wheel event counts as at most this much, so a fast wheel does not jump. */
const WHEEL_MAX_PX = 120;
/** A wheel that counts in lines or pages, in pixels. */
const WHEEL_UNIT_PX: Readonly<Record<number, number>> = { 1: 16, 2: 400 };

/** How much a wheel turn held with Cmd/Ctrl enlarges: above 1 for turning away from you. */
export function wheelZoomFactor(deltaY: number, deltaMode = 0): number {
  const px = deltaY * (WHEEL_UNIT_PX[deltaMode] ?? 1);
  return Math.exp(-Math.max(-WHEEL_MAX_PX, Math.min(px, WHEEL_MAX_PX)) * WHEEL_ZOOM_PER_PX);
}

/** `zoom` times `factor`, within the zoom steps. */
export const scaleZoom = (zoom: number, factor: number) => Math.max(ZOOM_MIN, Math.min(zoom * factor, ZOOM_MAX));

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

/** Settings saved before zoom or the panel tabs existed lack them; they get the defaults. */
const isSettings = (v: unknown): v is Pick<ViewSettings, "sidebar" | "fit" | "continuous" | "twoUp"> & Record<"zoom" | "panel" | "tab" | "panelWidth" | "thumbPx" | "gridThumbPx" | "props", unknown> => {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    (s.fit === "page" || s.fit === "width") &&
    [s.sidebar, s.continuous, s.twoUp].every((b) => typeof b === "boolean")
  );
};

const isSize = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const validZoom = (z: unknown) => (typeof z === "number" && z >= ZOOM_MIN && z <= ZOOM_MAX ? z : 1);

/** The view to start with: on a narrow screen the page list starts closed (it is a drawer over the pages). */
export const startView = (view: ViewSettings, narrow: boolean): ViewSettings => (narrow ? { ...view, panel: false } : view);

/** The view used last time on this computer. */
export function loadView(storage: Pick<Storage, "getItem">): ViewSettings {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(VIEW_KEY) ?? "null");
    if (!isSettings(parsed)) return DEFAULT_VIEW;
    const { sidebar, fit, continuous, twoUp, zoom, panel, tab, thumbPx, gridThumbPx, props } = parsed;
    const panelWidth = isSize(parsed.panelWidth) ? clampPanelWidth(parsed.panelWidth) : DEFAULT_VIEW.panelWidth;
    return {
      sidebar, fit, continuous, twoUp,
      zoom: validZoom(zoom),
      panel: typeof panel === "boolean" ? panel : true,
      tab: PANEL_TABS.find((x) => x === tab) ?? "pages",
      panelWidth,
      // Before thumbnails had a size of their own, they filled the sidebar.
      thumbPx: clampThumb(isSize(thumbPx) ? thumbPx : panelWidth - THUMB_INSET_PX),
      gridThumbPx: clampThumb(isSize(gridThumbPx) ? gridThumbPx : DEFAULT_VIEW.gridThumbPx),
      props: typeof props === "boolean" ? props : true,
    };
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
