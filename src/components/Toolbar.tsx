// Top bar in three zones (menubar-kit PLAYBOOK §2): files on the left, the
// mode tabs in the middle, view, undo and app commands on the right. Icons
// carry a tooltip (see IconButton). Page and document commands sit in the
// properties panel.
import { AppWindow, PanelLeft, PanelRight, Bot, CircleHelp, Columns2, FilePlus2, FolderOpen, Printer, Redo2, Save, SaveAll, Settings, Share2, SlidersHorizontal, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { useMessages } from "../i18n/context";
import { canZoom } from "../model/view";
import type { Mode } from "../state/useDocument";
import type { Workspace } from "../state/useWorkspace";
import { PROPS_KEY } from "../state/page-commands";
import { IconButton } from "./ui/IconButton";
import { ModeTabs } from "./ui/ModeTabs";

type Props = {
  ws: Workspace;
  busy: boolean;
  /** Opens PDFs into this window (adds them when it has a document). */
  onOpen: () => void;
  /** Opens PDFs in a new window; absent where there is one window (browser). */
  onOpenNew?: () => void;
  /** Inserts PDFs into this document, after the selected pages. */
  onInsert: () => void;
  onNewWindow?: () => void;
  onSave: () => void;
  onOverwrite: () => void;
  /** Absent where printing does not work (Android). */
  onPrint?: () => void;
  /** Sends the document to another app; absent where there is no share sheet. */
  onShare?: () => void;
  /** Narrow screens: shows or hides the page actions over the pages. */
  actionsShown: boolean;
  onToggleActions: () => void;
  /** The page view or the tool screen this document shows. */
  mode: Mode;
  onMode: (mode: Mode) => void;
  /** Opens the AI assistant settings; absent where there is no connection (browser). */
  onMcp?: () => void;
  mcpOn: boolean;
  /** Split view (two documents side by side) is on. */
  splitOn: boolean;
  onSplitView: () => void;
  /** Opens the settings window. */
  onSettings: () => void;
  onHelp: () => void;
  /** The side panel is open. */
  panelOpen: boolean;
  onTogglePanel: () => void;
  /** The properties panel on the right is open. */
  propsOpen: boolean;
  onToggleProps: () => void;
  /** One zoom step of the pages or the open tool; absent where nothing zooms (thumbnail grid). */
  onZoom?: (direction: 1 | -1) => void;
  zoom: number;
  /** Crop screen, annotate screen or wizard open: page commands are off. */
  cropping: boolean;
};

export function Toolbar(p: Props) {
  const t = useMessages();
  const { ws, busy, cropping } = p;
  const hasPages = ws.pages.length > 0;
  return (
    <header className="toolbar">
      <IconButton icon={PanelLeft} label={t.viewPanel} hint={t.viewPanelHint} shortcut="CmdOrCtrl+Alt+S" pressed={p.panelOpen} onClick={p.onTogglePanel} disabled={!hasPages || cropping} />
      <span className="sep" />
      {p.onNewWindow && <IconButton icon={AppWindow} label={t.newWindow} hint={t.tips.newWindow} shortcut="CmdOrCtrl+N" onClick={p.onNewWindow} />}
      {(!hasPages || p.onOpenNew) && (
        <IconButton icon={FolderOpen} label={t.open} hint={t.tips.open} shortcut="CmdOrCtrl+O" showLabel={!hasPages} onClick={hasPages ? p.onOpenNew : p.onOpen} disabled={busy} />
      )}
      {hasPages && <IconButton icon={FilePlus2} label={t.insertFiles} hint={t.tips.insert} shortcut="CmdOrCtrl+Shift+I" onClick={p.onInsert} disabled={busy} />}
      <IconButton icon={Save} label={t.saveAs} hint={t.tips.saveAs} shortcut="CmdOrCtrl+S" onClick={p.onSave} disabled={!hasPages || busy} />
      <IconButton icon={SaveAll} label={t.overwrite} hint={t.tips.overwrite} onClick={p.onOverwrite} disabled={!hasPages || busy} />
      {p.onShare && <IconButton icon={Share2} label={t.share} hint={t.tips.share} onClick={p.onShare} disabled={!hasPages || busy} />}
      {p.onPrint && <IconButton icon={Printer} label={t.print} hint={t.tips.print} shortcut="CmdOrCtrl+P" onClick={p.onPrint} disabled={!hasPages || busy} />}
      <IconButton className="narrow-only" icon={SlidersHorizontal} label={t.pageActions} hint={t.tips.pageActions} pressed={p.actionsShown} onClick={p.onToggleActions} disabled={!hasPages || cropping || p.mode !== "pages"} />
      <span className="spacer" />
      <ModeTabs mode={p.mode} hasPages={hasPages} busy={busy} onMode={p.onMode} />
      <span className="spacer" />
      {p.onZoom && (
        <>
          <IconButton icon={ZoomOut} label={t.viewZoomOut} shortcut="CmdOrCtrl+-" onClick={() => p.onZoom?.(-1)} disabled={!canZoom(p.zoom, -1)} />
          <IconButton icon={ZoomIn} label={t.viewZoomIn} shortcut="CmdOrCtrl+=" onClick={() => p.onZoom?.(1)} disabled={!canZoom(p.zoom, 1)} />
          <span className="sep" />
        </>
      )}
      <IconButton icon={Undo2} label={t.undo} hint={t.tips.undo} shortcut="CmdOrCtrl+Z" onClick={ws.undo} disabled={!ws.canUndo || busy} />
      <IconButton icon={Redo2} label={t.redo} hint={t.tips.redo} shortcut="CmdOrCtrl+Shift+Z" onClick={ws.redo} disabled={!ws.canRedo || busy} />
      <span className="sep" />
      <IconButton className="wide-only" icon={Columns2} label={t.splitViewButton} hint={t.menuSplitView} shortcut="CmdOrCtrl+Alt+D" pressed={p.splitOn} onClick={p.onSplitView} />
      {p.onMcp && <IconButton icon={Bot} label={t.mcpButton} pressed={p.mcpOn} onClick={p.onMcp} />}
      <IconButton icon={Settings} label={t.settings} hint={t.settingsHint} shortcut="CmdOrCtrl+," onClick={p.onSettings} />
      <IconButton icon={CircleHelp} label={t.helpManual} onClick={p.onHelp} />
      <IconButton className="wide-only" icon={PanelRight} label={t.viewProps} hint={t.viewPropsHint} shortcut={PROPS_KEY} pressed={p.propsOpen && !p.splitOn} onClick={p.onToggleProps} disabled={!hasPages || cropping || p.splitOn} />
    </header>
  );
}
