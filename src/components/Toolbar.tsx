import { useMessages } from "../i18n/context";
import { savePassword } from "../model/protection";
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
  onExport: () => void;
  onSplit: () => void;
  onCrop: () => void;
  onWizard: () => void;
  onAnnotate: () => void;
  onProtect: () => void;
  /** Starts text recognition; absent where there is no OCR engine (browser). */
  onOcr?: () => void;
  ocrBusy: boolean;
  /** Opens the AI assistant settings; absent where there is no connection (browser). */
  onMcp?: () => void;
  mcpOn: boolean;
  /** Crop screen, annotate screen or wizard open: their buttons are off. */
  cropping: boolean;
};

export function Toolbar({ ws, busy, onOpen, onOpenNew, onNewWindow, onSave, onOverwrite, onExport, onSplit, onCrop, onWizard, onAnnotate, onProtect, onOcr, ocrBusy, onMcp, mcpOn, cropping }: Props) {
  const t = useMessages();
  const hasPages = ws.pages.length > 0;
  const hasSelection = ws.selection.keys.size > 0;
  const locked = savePassword(ws.protection, ws.sources) !== undefined;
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
      <button onClick={onProtect} disabled={!hasPages || busy} className={locked ? "active" : ""} aria-pressed={locked}>
        {locked ? `🔒 ${t.protect}` : t.protect}
      </button>
      <span className="sep" />
      <button onClick={() => ws.rotate(-90)} disabled={!hasSelection} title={t.rotateLeft} aria-label={t.rotateLeft}>⟲</button>
      <button onClick={() => ws.rotate(90)} disabled={!hasSelection} title={t.rotateRight} aria-label={t.rotateRight}>⟳</button>
      <button onClick={ws.duplicate} disabled={!hasSelection}>{t.duplicate}</button>
      <button onClick={ws.remove} disabled={!hasSelection}>{t.delete}</button>
      <span className="sep" />
      <button onClick={onExport} disabled={!hasSelection || busy}>{t.exportSelection}</button>
      <button onClick={onSplit} disabled={!hasPages || busy}>{t.split}</button>
      <button onClick={onCrop} disabled={!hasPages || cropping}>{t.crop}</button>
      <button onClick={onAnnotate} disabled={!hasPages || cropping}>{t.annotate}</button>
      {onOcr && (
        <button onClick={onOcr} disabled={!hasPages || cropping || busy || ocrBusy} title={t.ocrHint}>
          {t.ocrButton}
        </button>
      )}
      <button onClick={onWizard} disabled={cropping}>{t.wizard}</button>
      <span className="spacer" />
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
