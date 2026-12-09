// One document in the window: its status line, the page view or a full-screen
// tool (crop, annotate, wizard), and its own dialogs. In split view two of
// these sit side by side; clicking one makes it the target of the menus.
import { useMessages } from "../i18n/context";
import type { Messages } from "../i18n/messages";
import { hasOcr } from "../platform/ocr";
import { hasWindows } from "../platform/windows";
import type { Doc } from "../state/useDocument";
import type { Status } from "../state/useFileActions";
import { CropScreen } from "./CropScreen";
import { DocumentArea } from "./DocumentArea";
import { AnnotateScreen } from "./marks/AnnotateScreen";
import { AssetsContext } from "./marks/assets-context";
import { OcrStatus } from "./OcrStatus";
import { ProtectDialog } from "./security/ProtectDialog";
import { SplitDialog } from "./SplitDialog";
import { WizardScreen } from "./wizard/WizardScreen";

function statusText(t: Messages, status: Status): string | null {
  switch (status.kind) {
    case "busy":
      return t.loading;
    case "saved":
      return t.saved(status.path);
    case "savedMany":
      return t.savedMany(status.count, status.folder);
    case "notice":
      return status.message;
    case "error":
      return status.action === "open" ? t.errorOpen(status.message) : t.errorSave(status.message);
    default:
      return null;
  }
}

type Props = {
  doc: Doc;
  /** "0" or "1"; split view finds panes by it. */
  paneId?: string;
  onSendPages?: (keys: ReadonlySet<string>, at: { x: number; y: number }) => void;
  /** Split view: a button to close this side. */
  onClose?: () => void;
  /** Split view: this pane gets the menu commands (shown with a frame). */
  active?: boolean;
  onFocus?: () => void;
};

function Body({ doc, onSendPages }: Pick<Props, "doc" | "onSendPages">) {
  const t = useMessages();
  const { ws, io, screen } = doc;
  switch (screen.kind) {
    case "wizard":
      return <WizardScreen ws={ws} onOpen={io.openDialog} onSave={io.saveAsNew} onClose={doc.closeScreen} />;
    case "crop":
      return <CropScreen ws={ws} startKey={screen.key} onDone={doc.closeScreen} />;
    case "annotate":
      return <AnnotateScreen ws={ws} startKey={screen.key} onDone={doc.closeScreen} />;
  }
  if (ws.pages.length === 0) {
    return (
      <main className="empty">
        <p>{t.empty}</p>
        <p className="muted">{onSendPages ? t.splitOpenHint : t.dropHint}</p>
        {onSendPages && <button onClick={doc.io.openDialog}>{t.open}</button>}
      </main>
    );
  }
  return (
    <DocumentArea
      ws={ws}
      views={doc.views}
      dragOut={hasWindows ? doc.dragOut : undefined}
      busy={doc.busy}
      onExport={io.exportSelection}
      onSplit={() => doc.setDialog("split")}
      onProtect={() => doc.setDialog("protect")}
      onOcr={hasOcr ? () => void doc.ocr.start() : undefined}
      ocrBusy={doc.ocr.state.kind === "running"}
      onSendPages={onSendPages}
    />
  );
}

export function DocumentPane({ doc, paneId, active, onFocus, onSendPages, onClose }: Props) {
  const t = useMessages();
  const { ws, io } = doc;
  const message = statusText(t, io.status);
  const frame = active === undefined ? "" : active ? " pane-active" : " pane-idle";
  return (
    <AssetsContext.Provider value={ws.assets}>
    <section className={`doc-pane${frame}`} data-pane={paneId} onPointerDownCapture={onFocus} onFocusCapture={onFocus}>
      {onClose && (
        <button className="pane-close" onClick={onClose} title={t.splitClose} aria-label={t.splitClose}>
          ✕
        </button>
      )}
      {message && (
        <p className={`status ${io.status.kind === "error" ? "status-error" : ""}`} role="status">
          {message}
        </p>
      )}
      <OcrStatus state={doc.ocr.state} onStop={doc.ocr.stop} onDismiss={doc.ocr.dismiss} />
      <Body doc={doc} onSendPages={onSendPages} />
      <ProtectDialog
        key={doc.dialog === "protect" ? "open" : "closed"}
        open={doc.dialog === "protect"}
        protection={ws.protection}
        opened={ws.sources}
        onDone={(next) => {
          doc.setDialog(null);
          if (next) ws.setProtection(next);
        }}
      />
      <SplitDialog
        open={doc.dialog === "split"}
        pageCount={ws.pages.length}
        onCancel={() => doc.setDialog(null)}
        onSplit={(groups) => {
          doc.setDialog(null);
          void io.split(groups);
        }}
      />
    </section>
    </AssetsContext.Provider>
  );
}
