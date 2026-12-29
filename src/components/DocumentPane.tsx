// One document in the window: its status line, the page view or a full-screen
// tool (crop, annotate, wizard), and its own dialogs. In split view two of
// these sit side by side; clicking one makes it the target of the menus.
import { useMessages } from "../i18n/context";
import type { Messages } from "../i18n/messages";
import { UNREADABLE_PICTURE } from "../platform/decode-picture";
import { hasOcr } from "../platform/ocr";
import { hasWindows } from "../platform/windows";
import { isAndroidApp, isNarrowScreen, shownPath } from "../platform/os";
import type { RangeGroup } from "../model/ranges";
import type { Protection } from "../model/protection";
import { pageContextMenu } from "../state/page-commands";
import type { DialogName, Doc } from "../state/useDocument";
import type { Status } from "../state/useFileActions";
import { CropScreen } from "./CropScreen";
import { DocumentArea } from "./DocumentArea";
import { AnnotateScreen } from "./marks/AnnotateScreen";
import { AssetsContext } from "./marks/assets-context";
import { OcrStatus } from "./OcrStatus";
import { ProtectDialog, ProtectForm } from "./security/ProtectDialog";
import { SplitDialog, SplitForm } from "./SplitDialog";
import { FinalDialog } from "./FinalDialog";
import { PrintDialog } from "./PrintDialog";
import { groupsIn, looseTexts, type Shown } from "../model/annots-shown";
import { PicturesDialog, PicturesForm } from "./PicturesDialog";
import { scopeIndices, type PictureOptions, type PictureScope } from "../model/picture-export";
import { WizardScreen } from "./wizard/WizardScreen";

function statusText(t: Messages, status: Status): string | null {
  switch (status.kind) {
    case "busy":
      return status.printing ? t.printing : t.loading;
    case "saved":
      return t.saved(shownPath(status.path));
    case "savedMany":
      return t.savedMany(status.count, shownPath(status.folder));
    case "notice":
      return status.message;
    case "error":
      if (status.action === "print") return t.errorPrint(status.message);
      if (status.message === UNREADABLE_PICTURE) return t.errorOpen(t.unreadablePicture);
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

/** Positions of the pages "Export as Pictures" covers for `scope`. */
function pictureIndices(doc: Doc, scope: PictureScope): number[] {
  const { ws, views } = doc;
  return scopeIndices(scope, ws.pages.map((p) => p.key), ws.selection.keys, views.currentKey);
}

function pictureCounts(doc: Doc): Record<PictureScope, number> {
  const count = (scope: PictureScope) => pictureIndices(doc, scope).length;
  return { all: count("all"), selected: count("selected"), current: count("current") };
}

/** Props of the split and password forms, wired to this document. */
function commandForms(doc: Doc) {
  const { ws, io } = doc;
  const close = () => doc.setDialog(null);
  return {
    protect: {
      protection: ws.protection,
      opened: ws.sources,
      onDone: (next: Protection | null) => {
        close();
        if (next) ws.setProtection(next);
      },
    },
    pictures: {
      counts: pictureCounts(doc),
      scope: doc.picturesOfSelected ? ("selected" as const) : undefined,
      onCancel: close,
      onExport: ({ scope, ...options }: PictureOptions) => {
        close();
        void io.exportPictures(pictureIndices(doc, scope), options);
      },
    },
    print: {
      found: groupsIn(doc.toPrint),
      shown: doc.views.shown,
      onCancel: close,
      onPrint: (shown: Shown) => {
        close();
        void io.print(shown, doc.toPrint);
      },
    },
    final: {
      hasAnnots: groupsIn(ws.pages).annots,
      looseTexts: looseTexts(ws.pages),
      onCancel: close,
      onSave: (annots: boolean) => {
        close();
        void io.saveFinal(annots);
      },
    },
    split: {
      pageCount: ws.pages.length,
      onCancel: close,
      onSplit: (groups: RangeGroup[]) => {
        close();
        void io.split(groups);
      },
    },
  };
}

/** The chosen command's options (split, password), shown in the properties panel. */
function CommandOptions({ doc }: { doc: Doc }) {
  const forms = commandForms(doc);
  if (doc.dialog === "protect") return <ProtectForm {...forms.protect} />;
  if (doc.dialog === "split") return <SplitForm {...forms.split} />;
  if (doc.dialog === "pictures") return <PicturesForm key={forms.pictures.scope} {...forms.pictures} />;
  return null;
}

/** Questions that are always asked in a dialog of their own. */
const ALWAYS_MODAL: ReadonlySet<DialogName> = new Set<DialogName>(["print", "final"]);

/** True when the properties panel is on screen, so command options go there instead of a dialog. */
function hasPanel(doc: Doc, splitView: boolean): boolean {
  return !splitView && doc.views.propsOpen && (!isNarrowScreen() || doc.views.actionsShown) && doc.screen.kind === "pages" && doc.ws.pages.length > 0;
}

function Body({ doc, onSendPages }: Pick<Props, "doc" | "onSendPages">) {
  const t = useMessages();
  const { ws, io, screen } = doc;
  switch (screen.kind) {
    case "wizard":
      return <WizardScreen ws={ws} views={doc.views} onOpen={io.openDialog} onSave={io.saveAs} onClose={doc.closeScreen} onFinishTool={doc.setFinishTool} />;
    case "crop":
      return <CropScreen ws={ws} views={doc.views} startKey={screen.key} onDone={doc.closeScreen} onFinishTool={doc.setFinishTool} />;
    case "annotate":
      return <AnnotateScreen ws={ws} views={doc.views} startKey={screen.key} onDone={doc.closeScreen} onFinishTool={doc.setFinishTool} />;
  }
  if (ws.pages.length === 0) {
    return (
      <main className="empty">
        <p>{t.empty}</p>
        {/* Nothing can be dropped onto the app on a phone or tablet. */}
        {!isAndroidApp && <p className="muted">{onSendPages ? t.splitOpenHint : t.dropHint}</p>}
        {onSendPages && <button onClick={doc.io.openDialog}>{t.open}</button>}
      </main>
    );
  }
  return (
    <DocumentArea
      ws={ws}
      views={doc.views}
      find={doc.find}
      dragOut={hasWindows ? doc.dragOut : undefined}
      busy={doc.busy}
      onExport={io.exportSelection}
      onSplit={() => doc.setDialog("split")}
      onPictures={() => doc.setDialog("pictures")}
      onFinal={() => doc.setDialog("final")}
      onProtect={() => doc.setDialog("protect")}
      onOcr={hasOcr ? () => void doc.ocr.start() : undefined}
      options={hasPanel(doc, Boolean(onSendPages)) && doc.dialog && !ALWAYS_MODAL.has(doc.dialog) ? <CommandOptions doc={doc} /> : null}
      ocrBusy={doc.ocr.state.kind === "running"}
      onSendPages={onSendPages}
      menu={pageContextMenu(t, doc)}
    />
  );
}

/** Split and password options as modals, where there is no properties panel; printing and the copy to send always ask in one. */
function CommandDialogs({ doc, open }: { doc: Doc; open: boolean }) {
  const forms = commandForms(doc);
  return (
    <>
      <ProtectDialog open={open && doc.dialog === "protect"} {...forms.protect} />
      <SplitDialog open={open && doc.dialog === "split"} {...forms.split} />
      <PicturesDialog open={open && doc.dialog === "pictures"} {...forms.pictures} />
      <PrintDialog open={doc.dialog === "print"} {...forms.print} />
      <FinalDialog open={doc.dialog === "final"} {...forms.final} />
    </>
  );
}

export function DocumentPane({ doc, paneId, active, onFocus, onSendPages, onClose }: Props) {
  const t = useMessages();
  const { io } = doc;
  const message = statusText(t, io.status);
  const frame = active === undefined ? "" : active ? " pane-active" : " pane-idle";
  return (
    <AssetsContext.Provider value={doc.ws.assets}>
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
      <CommandDialogs doc={doc} open={!hasPanel(doc, Boolean(onSendPages))} />
    </section>
    </AssetsContext.Provider>
  );
}
