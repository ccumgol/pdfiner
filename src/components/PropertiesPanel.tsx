// Right panel: what the selected pages are, and the commands for them and
// for the whole document. When a command with options is chosen (split,
// password), its options take the panel's place until done (M11-4).
import type { ReactNode } from "react";
import { useMessages } from "../i18n/context";
import { displaySize, type PageRef } from "../model/pages";
import { savePassword } from "../model/protection";
import type { Workspace } from "../state/useWorkspace";

const MM_PER_POINT = 25.4 / 72;

type Props = {
  ws: Workspace;
  busy: boolean;
  onExport: () => void;
  onSplit: () => void;
  onProtect: () => void;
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

function Actions({ ws, busy, onExport, onSplit, onProtect, onOcr, ocrBusy }: Omit<Props, "options">) {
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
          <button onClick={() => ws.rotate(-90)} disabled={!some}>⟲ {t.rotateLeft}</button>
          <button onClick={() => ws.rotate(90)} disabled={!some}>⟳ {t.rotateRight}</button>
          <button onClick={ws.duplicate} disabled={!some}>{t.duplicate}</button>
          <button onClick={ws.remove} disabled={!some}>{t.delete}</button>
          <button onClick={onExport} disabled={!some || busy}>{t.exportSelection}</button>
        </div>
      </section>
      <section>
        <h3>{t.propsDocActions}</h3>
        <div className="props-buttons">
          <button onClick={onSplit} disabled={busy}>{t.split}</button>
          <button onClick={onProtect} disabled={busy} className={locked ? "active" : ""} aria-pressed={locked}>
            {locked ? `🔒 ${t.protect}` : t.protect}
          </button>
          {onOcr && (
            <button onClick={onOcr} disabled={busy || ocrBusy} title={t.ocrHint}>
              {t.ocrButton}
            </button>
          )}
        </div>
      </section>
    </>
  );
}
