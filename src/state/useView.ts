// The view settings (remembered on this computer) and which page is in view.
import { useCallback, useMemo, useState } from "react";
import { ALL_SHOWN, type AnnotGroup, type Shown } from "../model/annots-shown";
import { clampPanelWidth, loadView, scaleZoom, startView, THUMB_INSET_PX, stepZoom, storeView, type ViewSettings } from "../model/view";
import { stepThumb } from "../model/thumb-size";
import { isNarrowScreen } from "../platform/os";
import type { Workspace } from "./useWorkspace";

/** The zoom of the full-screen tools (annotate, crop): starts at the fitted size each time a tool opens. */
function useToolZoom() {
  const [level, setLevel] = useState(1);
  const step = useCallback((direction: 1 | -1) => setLevel((z) => stepZoom(z, direction)), []);
  const by = useCallback((factor: number) => setLevel((z) => scaleZoom(z, factor)), []);
  const reset = useCallback(() => setLevel(1), []);
  return useMemo(() => ({ level, step, by, reset }), [level, step, by, reset]);
}
export type ToolZoom = ReturnType<typeof useToolZoom>;

export function useView(ws: Workspace) {
  const [view, setViewState] = useState<ViewSettings>(() => startView(loadView(localStorage), isNarrowScreen()));
  const [current, setCurrent] = useState<string | null>(null);
  /** Bumped when the page view should scroll to the current page. */
  const [jump, setJump] = useState(0);
  /** Which annotations are drawn; not remembered, so a document never opens with them hidden. */
  const [shown, setShown] = useState<Shown>(ALL_SHOWN);
  /** Narrow screens: the page actions (properties panel) are shown over the pages. */
  const [actionsShown, setActionsShown] = useState(false);
  const toggleActions = useCallback(() => setActionsShown((s) => !s), []);

  const toolZoom = useToolZoom();

  /** Changes some settings, always on top of the latest ones. */
  const setView = useCallback((change: Partial<ViewSettings>) => {
    setViewState((prev) => {
      const next = { ...prev, ...change };
      storeView(localStorage, next);
      return next;
    });
  }, []);

  /** One zoom step in (1) or out (-1). */
  const zoom = useCallback((direction: 1 | -1) => {
    setViewState((prev) => {
      const next = { ...prev, zoom: stepZoom(prev.zoom, direction) };
      storeView(localStorage, next);
      return next;
    });
  }, []);

  /** Zooms by any factor (the wheel with Cmd/Ctrl). */
  const zoomBy = useCallback((factor: number) => {
    setViewState((prev) => {
      const next = { ...prev, zoom: scaleZoom(prev.zoom, factor) };
      storeView(localStorage, next);
      return next;
    });
  }, []);

  /** Opens or closes the side panel; from the thumbnail grid it goes back to the pages with the panel open. */
  const togglePanel = useCallback(() => {
    setView(view.sidebar ? { panel: !view.panel } : { sidebar: true, panel: true });
  }, [setView, view.sidebar, view.panel]);

  // The sidebar's thumbnails and the ones filling the window each have their own size.
  const thumbPx = view.sidebar ? Math.min(view.thumbPx, view.panelWidth - THUMB_INSET_PX) : view.gridThumbPx;
  /** Larger (1) or smaller (-1) thumbnails, from the size on screen; the sidebar widens when they need it. */
  const stepThumbs = (direction: 1 | -1) => {
    const next = stepThumb(thumbPx, direction);
    setView(view.sidebar ? { thumbPx: next, panelWidth: clampPanelWidth(Math.max(view.panelWidth, next + THUMB_INSET_PX)) } : { gridThumbPx: next });
  };
  const toggleProps = useCallback(() => setView({ props: !view.props }), [setView, view.props]);

  const currentKey = current !== null && ws.order.includes(current) ? current : (ws.order[0] ?? null);
  const index = currentKey === null ? -1 : ws.order.indexOf(currentKey);

  /** Shows page `key` (picked in the sidebar or by paging). */
  const goTo = useCallback((key: string) => {
    setCurrent(key);
    setJump((n) => n + 1);
  }, []);

  /** One spread back or forward. */
  const page = (delta: -1 | 1) => {
    const step = view.twoUp ? 2 : 1;
    const start = index - (index % step);
    const next = Math.min(Math.max(start + delta * step, 0), ws.order.length - 1);
    if (next !== index && ws.order[next]) goTo(ws.order[next]);
  };

  return { view, setView, thumbPx, stepThumbs, toggleProps, propsOpen: view.props || actionsShown, zoom, zoomBy, toolZoom, togglePanel, panelOpen: view.sidebar && view.panel, actionsShown, toggleActions, currentKey, index, jump, goTo, follow: setCurrent, page, shown, showAll: () => setShown(ALL_SHOWN), toggleShown: (group: AnnotGroup) => setShown((s) => ({ ...s, [group]: !s[group] })) };
}

export type ViewState = ReturnType<typeof useView>;
