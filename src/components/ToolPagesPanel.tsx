// The page panel kept at the left of the full-screen tools (crop, annotate):
// the tool's page is outlined, and clicking a thumbnail takes the tool there.
// It is as wide as the sidebar of the page view, and can be dragged like it.
import { useMessages } from "../i18n/context";
import type { ViewState } from "../state/useView";
import type { Workspace } from "../state/useWorkspace";
import { PageGrid } from "./PageGrid";
import { PanelResizer } from "./side/PanelResizer";
import { THUMB_INSET_PX, usePanelWidth } from "./side/panel-width";

type Props = {
  ws: Workspace;
  views: ViewState;
  currentKey: string | null;
  /** Moves the tool by this many pages (the tools step through pages). */
  onGo: (delta: number) => void;
};

export function ToolPagesPanel({ ws, views, currentKey, onGo }: Props) {
  const t = useMessages();
  const { width, resizer } = usePanelWidth(views);
  const go = (key: string) => {
    const from = ws.order.indexOf(currentKey ?? "");
    const to = ws.order.indexOf(key);
    if (from >= 0 && to >= 0 && to !== from) onGo(to - from);
  };
  return (
    <aside className="side-panel side-bar tool-pages" aria-label={t.panelPages} style={{ width }}>
      <h2 className="panel-title">{t.panelPages}</h2>
      <div className="grid-wrap sidebar">
        <PageGrid ws={ws} vertical thumbWidth={width - THUMB_INSET_PX} currentKey={currentKey} onActivate={(key) => go(key)} />
      </div>
      <PanelResizer {...resizer} />
    </aside>
  );
}
