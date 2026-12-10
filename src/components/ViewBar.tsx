// The view bar: the page panel switch, paging, and how pages are fitted.
// Icons with tooltips (names too when "Show Button Names" is on).
import { BookOpen, ChevronLeft, ChevronRight, MoveHorizontal, PanelLeft, RectangleVertical, Rows3, ZoomIn, ZoomOut } from "lucide-react";
import { useMessages } from "../i18n/context";
import { canZoom, type ViewSettings } from "../model/view";
import { IconButton } from "./ui/IconButton";

type Props = {
  view: ViewSettings;
  onChange: (change: Partial<ViewSettings>) => void;
  /** One zoom step in (1) or out (-1). */
  onZoom: (direction: 1 | -1) => void;
  /** 1-based number of the page in view, and the page count. */
  page: number;
  total: number;
  onPage: (delta: -1 | 1) => void;
  /** Shown in the top bar (split view) rather than at the bottom. */
  inTopBar?: boolean;
};

export function ViewBar({ view, onChange: set, onZoom, page, total, onPage, inTopBar }: Props) {
  const t = useMessages();
  return (
    <div className={inTopBar ? "view-bar view-bar-top" : "view-bar"} role="toolbar" aria-label={t.menuView}>
      <IconButton icon={PanelLeft} label={t.viewSidebar} hint={`${t.viewSidebar}: ${t.viewSidebarHint}`} shortcut="CmdOrCtrl+Alt+S" pressed={view.sidebar} onClick={() => set({ sidebar: !view.sidebar })} />
      {view.sidebar && (
        <>
          <span className="sep" />
          <IconButton icon={ChevronLeft} label={t.viewPrev} onClick={() => onPage(-1)} disabled={page <= 1} />
          <span className="view-page-number">{t.pageOf(page, total)}</span>
          <IconButton icon={ChevronRight} label={t.viewNext} onClick={() => onPage(1)} disabled={page >= total} />
          {!inTopBar && <span className="spacer" />}
          {inTopBar && <span className="sep" />}
          <IconButton icon={ZoomOut} label={t.viewZoomOut} shortcut="CmdOrCtrl+-" onClick={() => onZoom(-1)} disabled={!canZoom(view.zoom, -1)} />
          <button type="button" className="zoom-level" data-tip={t.viewZoomHint} aria-label={t.viewZoomHint} onClick={() => set({ zoom: 1 })}>
            {t.viewZoomLevel(Math.round(view.zoom * 100))}
          </button>
          <IconButton icon={ZoomIn} label={t.viewZoomIn} shortcut="CmdOrCtrl+=" onClick={() => onZoom(1)} disabled={!canZoom(view.zoom, 1)} />
          <span className="segmented">
            <IconButton icon={RectangleVertical} label={t.viewFitPage} shortcut="CmdOrCtrl+0" pressed={view.fit === "page" && view.zoom === 1} onClick={() => set({ fit: "page", zoom: 1 })} />
            <IconButton icon={MoveHorizontal} label={t.viewFitWidth} shortcut="CmdOrCtrl+9" pressed={view.fit === "width" && view.zoom === 1} onClick={() => set({ fit: "width", zoom: 1 })} />
          </span>
          <IconButton icon={Rows3} label={t.viewContinuous} pressed={view.continuous} onClick={() => set({ continuous: !view.continuous })} />
          <IconButton icon={BookOpen} label={t.viewTwoUp} pressed={view.twoUp} onClick={() => set({ twoUp: !view.twoUp })} />
        </>
      )}
    </div>
  );
}
