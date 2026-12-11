// The view settings (remembered on this computer) and which page is in view.
import { useCallback, useState } from "react";
import { loadView, stepZoom, storeView, type ViewSettings } from "../model/view";
import type { Workspace } from "./useWorkspace";

export function useView(ws: Workspace) {
  const [view, setViewState] = useState<ViewSettings>(() => loadView(localStorage));
  const [current, setCurrent] = useState<string | null>(null);
  /** Bumped when the page view should scroll to the current page. */
  const [jump, setJump] = useState(0);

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

  /** Opens or closes the side panel; from the thumbnail grid it goes back to the pages with the panel open. */
  const togglePanel = useCallback(() => {
    setView(view.sidebar ? { panel: !view.panel } : { sidebar: true, panel: true });
  }, [setView, view.sidebar, view.panel]);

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

  return { view, setView, zoom, togglePanel, panelOpen: view.sidebar && view.panel, currentKey, index, jump, goTo, follow: setCurrent, page };
}

export type ViewState = ReturnType<typeof useView>;
