import { describe, expect, it } from "vitest";
import { scaleZoom, wheelZoomFactor, canZoom, clampPanelWidth, DEFAULT_VIEW, fitScale, loadView, PANEL_MAX_PX, PANEL_MIN_PX, spreadOf, spreads, startView, stepZoom, storeView } from "./view";

describe("spreads", () => {
  it("shows one page at a time", () => {
    expect(spreads(3, false)).toEqual([[0], [1], [2]]);
  });

  it("pairs pages side by side, the last one alone", () => {
    expect(spreads(5, true)).toEqual([[0, 1], [2, 3], [4]]);
    expect(spreads(0, true)).toEqual([]);
  });

  it("finds the spread of a page", () => {
    expect(spreadOf(3, true)).toBe(1);
    expect(spreadOf(3, false)).toBe(3);
  });
});

describe("fitScale", () => {
  const letter = { width: 612, height: 792 };

  it("fits the page height in a wide window", () => {
    expect(fitScale([letter], { width: 2000, height: 792 }, "page", 0)).toBe(1);
  });

  it("fits the width when asked", () => {
    expect(fitScale([letter], { width: 1224, height: 400 }, "width", 0)).toBe(2);
  });

  it("puts two pages and the gap across the width", () => {
    expect(fitScale([letter, letter], { width: 1234, height: 5000 }, "width", 10)).toBe(1);
  });

  it("is zero before the view has a size", () => {
    expect(fitScale([letter], { width: 0, height: 0 }, "page", 0)).toBe(0);
  });
});

describe("loadView", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };

  it("remembers the last view", () => {
    const storage = memory();
    const view = { ...DEFAULT_VIEW, sidebar: false, twoUp: true };
    storeView(storage, view);
    expect(loadView(storage)).toEqual(view);
  });

  it("falls back to the default for missing or broken settings", () => {
    const storage = memory();
    expect(loadView(storage)).toEqual(DEFAULT_VIEW);
    storage.setItem("pdfiner.view", "{bad");
    expect(loadView(storage)).toEqual(DEFAULT_VIEW);
    storage.setItem("pdfiner.view", JSON.stringify({ fit: "huge" }));
    expect(loadView(storage)).toEqual(DEFAULT_VIEW);
  });
});

describe("zoom steps", () => {
  it("moves to the next step in or out, and stops at the ends", () => {
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1, -1)).toBe(0.9);
    expect(stepZoom(1.2, 1)).toBe(1.25);
    expect(stepZoom(5, 1)).toBe(5);
    expect(stepZoom(0.25, -1)).toBe(0.25);
    expect(canZoom(5, 1)).toBe(false);
    expect(canZoom(5, -1)).toBe(true);
  });

  it("reads views saved before zoom existed at the fitted size", () => {
    const old = { sidebar: true, fit: "width", continuous: false, twoUp: false };
    expect(loadView({ getItem: () => JSON.stringify(old) })).toEqual({ ...old, zoom: 1, panel: true, tab: "pages", panelWidth: DEFAULT_VIEW.panelWidth, thumbPx: 152, gridThumbPx: 160, props: true });
    expect(loadView({ getItem: () => JSON.stringify({ ...old, zoom: 99 }) }).zoom).toBe(1);
  });
});

describe("side panel width", () => {
  it("never goes below the page-thumbnail width or above the maximum", () => {
    expect(clampPanelWidth(50)).toBe(PANEL_MIN_PX);
    expect(clampPanelWidth(9999)).toBe(PANEL_MAX_PX);
    expect(clampPanelWidth(250.4)).toBe(250);
  });

  it("keeps a saved width within the limits", () => {
    const saved = { ...DEFAULT_VIEW, panelWidth: 20 };
    expect(loadView({ getItem: () => JSON.stringify(saved) }).panelWidth).toBe(PANEL_MIN_PX);
  });
});

describe("thumbnail size and the properties panel", () => {
  const load = (saved: object) => loadView({ getItem: () => JSON.stringify(saved) });

  it("keeps thumbnails as they looked before they had a size of their own", () => {
    const { thumbPx: _, ...old } = { ...DEFAULT_VIEW, panelWidth: 300 };
    expect(load(old).thumbPx).toBe(252);
  });

  it("remembers sizes and a hidden properties panel, ignoring broken values", () => {
    expect(load({ ...DEFAULT_VIEW, thumbPx: 64, props: false })).toMatchObject({ thumbPx: 64, props: false });
    expect(load({ ...DEFAULT_VIEW, gridThumbPx: "big", props: "no" })).toMatchObject({ gridThumbPx: 160, props: true });
  });
});

describe("zooming with the wheel", () => {
  it("enlarges when the wheel turns away and undoes it when it turns back", () => {
    expect(wheelZoomFactor(-100)).toBeGreaterThan(1.1);
    expect(wheelZoomFactor(-100) * wheelZoomFactor(100)).toBeCloseTo(1);
  });

  it("counts line steps as pixels and never jumps far at once", () => {
    expect(wheelZoomFactor(3, 1)).toBeCloseTo(wheelZoomFactor(48));
    expect(wheelZoomFactor(-5000)).toBe(wheelZoomFactor(-120));
  });

  it("stays within the zoom steps", () => {
    expect(scaleZoom(4.9, 2)).toBe(5);
    expect(scaleZoom(0.26, 0.5)).toBe(0.25);
  });
});

describe("startView", () => {
  it("starts with the page list closed on a narrow screen, where it would cover the page", () => {
    expect(startView({ ...DEFAULT_VIEW, panel: true }, true)).toEqual({ ...DEFAULT_VIEW, panel: false });
  });

  it("keeps the remembered page list on a wide screen", () => {
    const view = { ...DEFAULT_VIEW, panel: true };
    expect(startView(view, false)).toBe(view);
  });
});
