import { useMessages } from "../i18n/context";
import type { Workspace } from "../state/useWorkspace";

type Props = {
  ws: Workspace;
  busy: boolean;
  onOpen: () => void;
  onSave: () => void;
  onOverwrite: () => void;
  onExport: () => void;
  onSplit: () => void;
  onCrop: () => void;
  onWizard: () => void;
  /** Crop screen or wizard open: their buttons are off. */
  cropping: boolean;
};

export function Toolbar({ ws, busy, onOpen, onSave, onOverwrite, onExport, onSplit, onCrop, onWizard, cropping }: Props) {
  const t = useMessages();
  const hasPages = ws.pages.length > 0;
  const hasSelection = ws.selection.keys.size > 0;
  return (
    <header className="toolbar">
      <strong className="brand">{t.appName}</strong>
      <button onClick={onOpen} disabled={busy}>{hasPages ? t.addFiles : t.open}</button>
      <button onClick={onSave} disabled={!hasPages || busy}>{t.saveAsNew}</button>
      <button onClick={onOverwrite} disabled={!hasPages || busy}>{t.overwrite}</button>
      <span className="sep" />
      <button onClick={() => ws.rotate(-90)} disabled={!hasSelection} title={t.rotateLeft} aria-label={t.rotateLeft}>⟲</button>
      <button onClick={() => ws.rotate(90)} disabled={!hasSelection} title={t.rotateRight} aria-label={t.rotateRight}>⟳</button>
      <button onClick={ws.duplicate} disabled={!hasSelection}>{t.duplicate}</button>
      <button onClick={ws.remove} disabled={!hasSelection}>{t.delete}</button>
      <span className="sep" />
      <button onClick={onExport} disabled={!hasSelection || busy}>{t.exportSelection}</button>
      <button onClick={onSplit} disabled={!hasPages || busy}>{t.split}</button>
      <button onClick={onCrop} disabled={!hasPages || cropping}>{t.crop}</button>
      <button onClick={onWizard} disabled={cropping}>{t.wizard}</button>
      <span className="spacer" />
      <button onClick={ws.undo} disabled={!ws.canUndo || busy}>{t.undo}</button>
      <button onClick={ws.redo} disabled={!ws.canRedo || busy}>{t.redo}</button>
    </header>
  );
}
