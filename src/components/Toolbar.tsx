// Top bar: files, the big tools and undo. The main commands keep their
// names next to the icons; the rest are icons with a tooltip (see
// IconButton). Page and document commands sit in the properties panel.
import { AppWindow, Bot, CircleHelp, Columns2, Crop, FilePlus2, FolderOpen, PenLine, Redo2, Save, SaveAll, Tags, Undo2, WandSparkles, ZoomIn, ZoomOut } from "lucide-react";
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
  onNewWindow?: () => void;
  onSave: () => void;
  onOverwrite: () => void;
  onCrop: () => void;
  onWizard: () => void;
  onAnnotate: () => void;
  /** Opens the AI assistant settings; absent where there is no connection (browser). */
  onMcp?: () => void;
  mcpOn: boolean;
  /** Split view (two documents side by side) is on. */
  splitOn: boolean;
  onSplitView: () => void;
  /** "Show Button Names" is on. */
  labelsOn: boolean;
  onToggleLabels: () => void;
  onHelp: () => void;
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
      <strong className="brand">{t.appName}</strong>
      {p.onNewWindow && <IconButton icon={AppWindow} label={t.newWindow} shortcut="CmdOrCtrl+N" onClick={p.onNewWindow} />}
      {(!hasPages || p.onOpenNew) && (
        <IconButton icon={FolderOpen} label={t.open} showLabel={!hasPages} onClick={hasPages ? p.onOpenNew : p.onOpen} disabled={busy} />
      )}
      {hasPages && <IconButton icon={FilePlus2} label={t.addFiles} shortcut="CmdOrCtrl+O" onClick={p.onOpen} disabled={busy} />}
      <IconButton icon={Save} label={t.saveAsNew} shortcut="CmdOrCtrl+S" showLabel onClick={p.onSave} disabled={!hasPages || busy} />
      <IconButton icon={SaveAll} label={t.overwrite} onClick={p.onOverwrite} disabled={!hasPages || busy} />
      <span className="sep" />
      <IconButton icon={Crop} label={t.crop} showLabel onClick={p.onCrop} disabled={!hasPages || cropping} />
      <IconButton icon={PenLine} label={t.annotate} showLabel onClick={p.onAnnotate} disabled={!hasPages || cropping} />
      <IconButton icon={WandSparkles} label={t.wizard} showLabel onClick={p.onWizard} disabled={cropping} />
      <span className="spacer" />
      {p.onZoom && (
        <>
          <IconButton icon={ZoomOut} label={t.viewZoomOut} shortcut="CmdOrCtrl+-" onClick={() => p.onZoom?.(-1)} disabled={!hasPages || cropping || !canZoom(p.zoom, -1)} />
          <IconButton icon={ZoomIn} label={t.viewZoomIn} shortcut="CmdOrCtrl+=" onClick={() => p.onZoom?.(1)} disabled={!hasPages || cropping || !canZoom(p.zoom, 1)} />
          <span className="sep" />
        </>
      )}
      <IconButton icon={Undo2} label={t.undo} shortcut="CmdOrCtrl+Z" onClick={ws.undo} disabled={!ws.canUndo || busy} />
      <IconButton icon={Redo2} label={t.redo} shortcut="CmdOrCtrl+Shift+Z" onClick={ws.redo} disabled={!ws.canRedo || busy} />
      <span className="sep" />
      <IconButton icon={Columns2} label={t.splitViewButton} hint={t.menuSplitView} shortcut="CmdOrCtrl+Alt+D" pressed={p.splitOn} onClick={p.onSplitView} />
      {p.onMcp && <IconButton icon={Bot} label={t.mcpButton} pressed={p.mcpOn} onClick={p.onMcp} />}
      <IconButton icon={Tags} label={t.viewLabels} hint={t.viewLabelsHint} pressed={p.labelsOn} onClick={p.onToggleLabels} />
      <IconButton icon={CircleHelp} label={t.helpManual} onClick={p.onHelp} />
    </header>
  );
}
