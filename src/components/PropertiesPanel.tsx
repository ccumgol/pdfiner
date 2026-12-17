// Right panel: what the selected pages are, and the commands for them and
// for the whole document. When a command with options is chosen (split,
// password), its options take the panel's place until done (M11-4).
import { Copy, FileOutput, ImageDown, Lock, Send, RotateCcw, RotateCw, ScanText, Split, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useMessages } from "../i18n/context";
import { displaySize, type PageRef } from "../model/pages";
import { savePassword } from "../model/protection";
import type { Workspace } from "../state/useWorkspace";
import { IconButton } from "./ui/IconButton";

const MM_PER_POINT = 25.4 / 72;

type Props = {
  ws: Workspace;
  busy: boolean;
  onExport: () => void;
  onSplit: () => void;
  onPictures: () => void;
  onProtect: () => void;
  /** Saves a copy to send out. */
  onFinal: () => void;
  /** Starts text recognition; absent where there is no OCR engine (browser). */
  onOcr?: () => void;
  ocrBusy: boolean;
  options: ReactNode;
};

function PageFacts({ pages }: { pages: readonly PageRef[] }) {
  const t = useMessages();
  if (pages.length === 0) return <p className="muted">{t.propsNoSelection}</p>;
  const first = pages[0];
  const { width, height } = displaySize(first);
  const mm = (pt: number) => Math.round(pt * MM_PER_POINT);
  return (
    <dl className="props-facts">
      <dt>{t.propsSelected(pages.length)}</dt>
      <dd>{t.propsSize(mm(width), mm(height))}</dd>
      {first.rotation !== 0 && <dd>{t.propsRotation(first.rotation)}</dd>}
    </dl>
  );
}

export function PropertiesPanel({ ws, options, ...actions }: Props) {
  const t = useMessages();
  return (
    <aside className="side-panel props-panel" aria-label={t.panelProperties}>
      <h2 className="panel-title">{t.panelProperties}</h2>
      {options ? <section className="props-options">{options}</section> : <Actions ws={ws} {...actions} />}
    </aside>
  );
}

function Actions({ ws, busy, onExport, onSplit, onPictures, onProtect, onFinal, onOcr, ocrBusy }: Omit<Props, "options">) {
  const t = useMessages();
  const selected = ws.pages.filter((p) => ws.selection.keys.has(p.key));
  const some = selected.length > 0;
  const locked = savePassword(ws.protection, ws.sources) !== undefined;
  return (
    <>
      <section>
        <h3>{t.propsPageActions}</h3>
        <PageFacts pages={selected} />
        <div className="props-buttons">
          <IconButton icon={RotateCcw} label={t.rotateLeft} shortcut="CmdOrCtrl+[" showLabel onClick={() => ws.rotate(-90)} disabled={!some} />
          <IconButton icon={RotateCw} label={t.rotateRight} shortcut="CmdOrCtrl+]" showLabel onClick={() => ws.rotate(90)} disabled={!some} />
          <IconButton icon={Copy} label={t.duplicate} shortcut="CmdOrCtrl+D" showLabel onClick={ws.duplicate} disabled={!some} />
          <IconButton icon={Trash2} label={t.delete} showLabel onClick={ws.remove} disabled={!some} />
          <IconButton icon={FileOutput} label={t.exportSelection} shortcut="CmdOrCtrl+E" showLabel onClick={onExport} disabled={!some || busy} />
        </div>
      </section>
      <section>
        <h3>{t.propsDocActions}</h3>
        <div className="props-buttons">
          <IconButton icon={Split} label={t.split} showLabel onClick={onSplit} disabled={busy} />
          <IconButton icon={ImageDown} label={t.exportPictures} showLabel onClick={onPictures} disabled={busy} />
          <IconButton icon={Lock} label={t.protect} showLabel pressed={locked} onClick={onProtect} disabled={busy} />
          <IconButton icon={Send} label={t.finalSave} showLabel onClick={onFinal} disabled={busy} />
          {onOcr && <IconButton icon={ScanText} label={t.ocrButton} hint={t.ocrHint} showLabel onClick={onOcr} disabled={busy || ocrBusy} />}
        </div>
      </section>
    </>
  );
}
