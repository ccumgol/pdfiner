// Top bar: files, the big tools and undo. Page and document commands sit in
// the properties panel (PropertiesPanel).
import { useMessages } from "../i18n/context";
import type { Workspace } from "../state/useWorkspace";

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
  /** Crop screen, annotate screen or wizard open: their buttons are off. */
  cropping: boolean;
};

export function Toolbar({ ws, busy, onOpen, onOpenNew, onNewWindow, onSave, onOverwrite, onCrop, onWizard, onAnnotate, onMcp, mcpOn, splitOn, onSplitView, cropping }: Props) {
  const t = useMessages();
  const hasPages = ws.pages.length > 0;
  return (
    <header className="toolbar">
      <strong className="brand">{t.appName}</strong>
      {onNewWindow && <button onClick={onNewWindow} title="⌘/Ctrl+N">{t.newWindow}</button>}
      {(!hasPages || onOpenNew) && (
        <button onClick={hasPages ? onOpenNew : onOpen} disabled={busy}>{t.open}</button>
      )}
      {hasPages && <button onClick={onOpen} disabled={busy}>{t.addFiles}</button>}
      <button onClick={onSave} disabled={!hasPages || busy}>{t.saveAsNew}</button>
      <button onClick={onOverwrite} disabled={!hasPages || busy}>{t.overwrite}</button>
      <span className="sep" />
      <button onClick={onCrop} disabled={!hasPages || cropping}>{t.crop}</button>
      <button onClick={onAnnotate} disabled={!hasPages || cropping}>{t.annotate}</button>
      <button onClick={onWizard} disabled={cropping}>{t.wizard}</button>
      <span className="spacer" />
      <button onClick={onSplitView} className={splitOn ? "active" : ""} aria-pressed={splitOn} title={t.menuSplitView}>
        {t.splitViewButton}
      </button>
      {onMcp && (
        <button onClick={onMcp} className={mcpOn ? "active" : ""} aria-pressed={mcpOn}>
          {t.mcpButton}
        </button>
      )}
      <button onClick={ws.undo} disabled={!ws.canUndo || busy}>{t.undo}</button>
      <button onClick={ws.redo} disabled={!ws.canRedo || busy}>{t.redo}</button>
    </header>
  );
}
