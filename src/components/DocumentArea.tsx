// The window body with a document open: the page panel (thumbnails) on the
// left and the pages in the middle, or all thumbnails when the panel is
// hidden; the properties panel on the right (not in split view, where the
// menus carry its commands) and the view bar below (in split view, the
// view options of the side in use go to the window's top bar).
import { SidePanel } from "./side/SidePanel";
import { useEffect, type ReactNode } from "react";
import { useMessages } from "../i18n/context";
import type { FindState } from "../state/useFind";
import type { ViewState } from "../state/useView";
import type { Workspace } from "../state/useWorkspace";
import { AnnotsShownContext } from "./annots-context";
import type { MenuItemSpec } from "../state/command";
import { ContextMenu } from "./ui/ContextMenu";
import { usePageMenu } from "./usePageMenu";
import { ThumbSizer } from "./ThumbSizer";
import { FindBar } from "./FindBar";
import { FoundContext } from "./FindMarks";
import { PageGrid } from "./PageGrid";
import { PageView } from "./PageView";
import { PropertiesPanel } from "./PropertiesPanel";
import type { DragOutHandlers } from "./useDragOut";
import { InTopBar } from "./ui/top-bar";
import { ViewBar } from "./ViewBar";
import { isNarrowScreen } from "../platform/os";

const PAGING_KEYS: Record<string, -1 | 1> = { PageUp: -1, ArrowLeft: -1, PageDown: 1, ArrowRight: 1 };

type Props = {
  ws: Workspace;
  views: ViewState;
  dragOut?: DragOutHandlers;
  busy: boolean;
  onExport: () => void;
  onSplit: () => void;
  onPictures: () => void;
  onProtect: () => void;
  onFinal: () => void;
  onOcr?: () => void;
  ocrBusy: boolean;
  /** Options of the chosen command (split, password); replace the panel's buttons. */
  options: ReactNode;
  /** Split view: pages dropped on the other pane. */
  find: FindState;
  /** The menu of the right mouse button on a page or thumbnail. */
  menu: readonly MenuItemSpec[];
  onSendPages?: (keys: ReadonlySet<string>, at: { x: number; y: number }) => void;
};

/** Page Up/Down and ←/→ turn pages in the page view (not while typing or on a thumbnail). */
function usePagingKeys(views: ViewState) {
  const { view, page } = views;
  useEffect(() => {
    if (!view.sidebar) return;
    const onKey = (e: KeyboardEvent) => {
      const delta = PAGING_KEYS[e.key];
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (!delta || e.metaKey || e.ctrlKey || target?.closest("input, textarea, .grid")) return;
      e.preventDefault();
      page(delta);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view.sidebar, page]);
}


export function DocumentArea({ ws, views, find, dragOut, onSendPages, menu, ...panel }: Props) {
  const t = useMessages();
  const { view, setView, currentKey, goTo } = views;
  usePagingKeys(views);
  const pageMenu = usePageMenu(ws);
  const count = ws.selection.keys.size;

  return (
    <AnnotsShownContext.Provider value={views.shown}>
    <FoundContext.Provider value={find.marked}>
    <div className={views.actionsShown ? "doc-area actions-shown" : "doc-area"}>
      <div className="doc-main">
        {view.sidebar && view.panel && (
          <SidePanel
            ws={ws}
            views={views}
            pages={(thumbWidth) => (
            <div className="grid-wrap sidebar" onContextMenu={pageMenu.onContextMenu}>
              <PageGrid
                ws={ws}
                dragOut={dragOut}
                sidebar
                thumbWidth={thumbWidth}
                currentKey={currentKey}
                onActivate={(key) => {
                  goTo(key);
                  if (isNarrowScreen()) setView({ panel: false }); // the drawer closes once a page is picked
                }}
                onSendPages={onSendPages}
              />
            </div>
            )}
          />
        )}
        {view.sidebar ? (
          <main className="center page-center">
            {find.open && <FindBar find={find} />}
            <PageView onContextMenu={pageMenu.onContextMenu} ws={ws} view={view} currentKey={currentKey} onCurrent={views.follow} jump={views.jump} onZoomBy={views.zoomBy} />
          </main>
        ) : (
          <main className="center grid-wrap" onContextMenu={pageMenu.onContextMenu}>
            <p className="doc-title">
              {ws.sources.map((s) => s.file.name).join(" + ")} · {t.pages(ws.pages.length)}
              {count > 0 && ` · ${t.selectedCount(count)}`}
              <ThumbSizer views={views} />
            </p>
            <PageGrid
              ws={ws}
              dragOut={dragOut}
              thumbWidth={view.gridThumbPx}
              onSendPages={onSendPages}
              onActivate={(key, open) => {
                if (!open) return;
                setView({ sidebar: true });
                goTo(key);
              }}
            />
          </main>
        )}
        {!onSendPages && views.propsOpen && <PropertiesPanel ws={ws} {...panel} />}
      </div>
      {onSendPages ? (
        <InTopBar>
          <ViewBar view={view} onChange={setView} onZoom={views.zoom} page={views.index + 1} total={ws.pages.length} onPage={views.page} shown={views.shown} onToggleShown={views.toggleShown} onFind={find.show} inTopBar />
        </InTopBar>
      ) : (
        <ViewBar view={view} onChange={setView} onZoom={views.zoom} page={views.index + 1} total={ws.pages.length} onPage={views.page} shown={views.shown} onToggleShown={views.toggleShown} onFind={find.show} />
      )}
      {pageMenu.at && <ContextMenu key={`${pageMenu.at.x},${pageMenu.at.y}`} items={menu} at={pageMenu.at} label={t.menuPage} onClose={pageMenu.close} />}
    </div>
    </FoundContext.Provider>
    </AnnotsShownContext.Provider>
  );
}
