// The left sidebar: tabs for the page thumbnails, the table of contents,
// the marks and the page tags. The chosen tab is remembered with the view.
import { GalleryVertical, ListTree, MessageSquareText, Tag, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useMessages } from "../../i18n/context";
import { PANEL_TABS, type PanelTab } from "../../model/view";
import type { ViewState } from "../../state/useView";
import type { Workspace } from "../../state/useWorkspace";
import { ThumbSizer } from "../ThumbSizer";
import { IconButton } from "../ui/IconButton";
import { MarksPanel } from "./MarksPanel";
import { OutlinePanel } from "./OutlinePanel";
import { usePanelWidth } from "./panel-width";
import { PanelResizer } from "./PanelResizer";
import { TagsPanel } from "./TagsPanel";

const TAB_ICONS: Readonly<Record<PanelTab, LucideIcon>> = { pages: GalleryVertical, outline: ListTree, marks: MessageSquareText, tags: Tag };

type Props = {
  ws: Workspace;
  views: ViewState;
  /** The thumbnails at a given width (drawn by the caller, which owns dragging pages). */
  pages: (thumbWidth: number) => ReactNode;
};

export function SidePanel({ ws, views, pages }: Props) {
  const t = useMessages();
  const tab = views.view.tab;
  const { width, thumbWidth, resizer } = usePanelWidth(views);
  const names: Readonly<Record<PanelTab, string>> = { pages: t.panelPages, outline: t.panelOutline, marks: t.panelMarks, tags: t.panelTags };
  return (
    <aside className={`side-panel side-bar tab-${tab}`} aria-label={names[tab]} style={{ width }}>
      <div className="side-tabs" role="tablist">
        {PANEL_TABS.map((x) => (
          <IconButton key={x} icon={TAB_ICONS[x]} label={names[x]} role="tab" aria-selected={x === tab} pressed={x === tab} onClick={() => views.setView({ tab: x })} />
        ))}
      </div>
      <div className="panel-title side-title">
        <h2>{names[tab]}</h2>
        {tab === "pages" && <ThumbSizer views={views} />}
      </div>
      {tab === "pages" && pages(thumbWidth)}
      {tab === "outline" && <OutlinePanel ws={ws} views={views} />}
      {tab === "marks" && <MarksPanel ws={ws} views={views} />}
      {tab === "tags" && <TagsPanel ws={ws} views={views} />}
      <PanelResizer {...resizer} />
    </aside>
  );
}
