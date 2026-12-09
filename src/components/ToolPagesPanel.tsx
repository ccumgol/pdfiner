// The page panel kept at the left of the full-screen tools (crop, annotate):
// the tool's page is outlined, and clicking a thumbnail takes the tool there.
import { useMessages } from "../i18n/context";
import type { Workspace } from "../state/useWorkspace";
import { PageGrid } from "./PageGrid";

const TOOL_THUMB_PX = 96;

type Props = {
  ws: Workspace;
  currentKey: string | null;
  /** Moves the tool by this many pages (the tools step through pages). */
  onGo: (delta: number) => void;
};

export function ToolPagesPanel({ ws, currentKey, onGo }: Props) {
  const t = useMessages();
  const go = (key: string) => {
    const from = ws.order.indexOf(currentKey ?? "");
    const to = ws.order.indexOf(key);
    if (from >= 0 && to >= 0 && to !== from) onGo(to - from);
  };
  return (
    <aside className="side-panel pages-panel tool-pages" aria-label={t.panelPages}>
      <h2 className="panel-title">{t.panelPages}</h2>
      <div className="grid-wrap sidebar">
        <PageGrid ws={ws} vertical thumbWidth={TOOL_THUMB_PX} currentKey={currentKey} onActivate={(key) => go(key)} />
      </div>
    </aside>
  );
}
