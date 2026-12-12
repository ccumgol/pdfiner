// Top bar: files, the big tools and undo. The main commands keep their
// names next to the icons; the rest are icons with a tooltip (see
// IconButton). Page and document commands sit in the properties panel.
import { AppWindow, PanelLeft, Bot, CircleHelp, Columns2, Crop, FilePlus2, FolderOpen, PenLine, Printer, Redo2, Save, SaveAll, Settings, Undo2, WandSparkles, ZoomIn, ZoomOut } from "lucide-react";
import { useMessages } from "../i18n/context";
import { canZoom } from "../model/view";
import type { Workspace } from "../state/useWorkspace";
import { IconButton } from "./ui/IconButton";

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
  onPrint: () => void;
  onCrop: () => void;
  onWizard: () => void;
  onAnnotate: () => void;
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
  /** One zoom step of the page view; absent when the page view is not shown (thumbnail grid). */
  onZoom?: (direction: 1 | -1) => void;
  zoom: number;
  /** Crop screen, annotate screen or wizard open: their buttons are off. */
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
      <IconButton icon={Printer} label={t.print} hint={t.tips.print} shortcut="CmdOrCtrl+P" onClick={p.onPrint} disabled={!hasPages || busy} />
      <span className="sep" />
      <IconButton icon={Crop} label={t.crop} hint={t.tips.crop} showLabel onClick={p.onCrop} disabled={!hasPages || cropping} />
      <IconButton icon={PenLine} label={t.annotate} hint={t.tips.annotate} showLabel onClick={p.onAnnotate} disabled={!hasPages || cropping} />
      <IconButton icon={WandSparkles} label={t.wizard} hint={t.tips.wizard} showLabel onClick={p.onWizard} disabled={cropping} />
      <span className="spacer" />
      {p.onZoom && (
        <>
          <IconButton icon={ZoomOut} label={t.viewZoomOut} shortcut="CmdOrCtrl+-" onClick={() => p.onZoom?.(-1)} disabled={!hasPages || cropping || !canZoom(p.zoom, -1)} />
          <IconButton icon={ZoomIn} label={t.viewZoomIn} shortcut="CmdOrCtrl+=" onClick={() => p.onZoom?.(1)} disabled={!hasPages || cropping || !canZoom(p.zoom, 1)} />
          <span className="sep" />
        </>
      )}
      <IconButton icon={Undo2} label={t.undo} hint={t.tips.undo} shortcut="CmdOrCtrl+Z" onClick={ws.undo} disabled={!ws.canUndo || busy} />
      <IconButton icon={Redo2} label={t.redo} hint={t.tips.redo} shortcut="CmdOrCtrl+Shift+Z" onClick={ws.redo} disabled={!ws.canRedo || busy} />
      <span className="sep" />
      <IconButton icon={Columns2} label={t.splitViewButton} hint={t.menuSplitView} shortcut="CmdOrCtrl+Alt+D" pressed={p.splitOn} onClick={p.onSplitView} />
      {p.onMcp && <IconButton icon={Bot} label={t.mcpButton} pressed={p.mcpOn} onClick={p.onMcp} />}
      <IconButton icon={Settings} label={t.settings} hint={t.settingsHint} shortcut="CmdOrCtrl+," onClick={p.onSettings} />
      <IconButton icon={CircleHelp} label={t.helpManual} onClick={p.onHelp} />
    </header>
  );
}
