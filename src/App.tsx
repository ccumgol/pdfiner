import { useEffect, useState } from "react";
import { CropScreen } from "./components/CropScreen";
import { PageGrid } from "./components/PageGrid";
import { SplitDialog } from "./components/SplitDialog";
import { Toolbar } from "./components/Toolbar";
import { WizardScreen } from "./components/wizard/WizardScreen";
import { useMessages } from "./i18n/context";
import type { Messages } from "./i18n/messages";
import { confirmDialog, onPdfDropped } from "./platform/files";
import { useFileActions, type Status } from "./state/useFileActions";
import { useWorkspace, type Workspace } from "./state/useWorkspace";
import "./App.css";

function statusText(t: Messages, status: Status): string | null {
  switch (status.kind) {
    case "busy":
      return t.loading;
    case "saved":
      return t.saved(status.path);
    case "savedMany":
      return t.savedMany(status.count, status.folder);
    case "error":
      return status.action === "open" ? t.errorOpen(status.message) : t.errorSave(status.message);
    default:
      return null;
  }
}

const isTyping = (e: KeyboardEvent) =>
  e.target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(e.target.tagName);

/**
 * Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z (or Ctrl+Y) everywhere; Delete, Cmd/Ctrl+A and
 * Escape only on the page grid (the crop screen has its own keys). The
 * wizard handles its own keys.
 */
function useShortcuts(ws: Workspace, onGrid: boolean, enabled: boolean) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!enabled || isTyping(e)) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === "z" && e.shiftKey) void ws.redo();
      else if (mod && (key === "z" || key === "y")) void (key === "z" ? ws.undo() : ws.redo());
      else if (!onGrid) return;
      else if ((key === "delete" || key === "backspace") && ws.selection.keys.size > 0) void ws.remove();
      else if (mod && key === "a") ws.selectAll();
      else if (key === "escape") ws.clearSelection();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ws, onGrid, enabled]);
}

/** The page the crop screen opens on: the last clicked selected page, else the first. */
function cropStartKey(ws: Workspace): string | null {
  const { anchor, keys } = ws.selection;
  if (anchor && keys.has(anchor)) return anchor;
  return ws.pages.find((p) => keys.has(p.key))?.key ?? ws.pages[0]?.key ?? null;
}

export default function App() {
  const t = useMessages();
  const ws = useWorkspace();
  const io = useFileActions(ws);
  const [splitOpen, setSplitOpen] = useState(false);
  const [cropKey, setCropKey] = useState<string | null>(null);
  const busy = io.status.kind === "busy";
  const [wizardOpen, setWizardOpen] = useState(false);
  const cropping = cropKey !== null && ws.pages.length > 0;
  const wizard = wizardOpen;
  useShortcuts(ws, !cropping && !wizard, !wizard);

  const { add } = io;
  useEffect(() => {
    const unlisten = onPdfDropped((files) => void add(files));
    return () => void unlisten.then((fn) => fn());
  }, [add]);

  const confirmOverwrite = async () => {
    const name = ws.sources[0]?.file.name;
    if (!name) return;
    const ok = await confirmDialog(t.confirmOverwrite(name), t.confirmOverwriteTitle);
    if (ok) await io.overwrite();
  };

  const message = statusText(t, io.status);
  const count = ws.selection.keys.size;

  return (
    <div className="app">
      <Toolbar
        ws={ws}
        busy={busy}
        onOpen={io.openDialog}
        onSave={io.saveAsNew}
        onOverwrite={confirmOverwrite}
        onExport={io.exportSelection}
        onSplit={() => setSplitOpen(true)}
        onCrop={() => setCropKey(cropStartKey(ws))}
        onWizard={() => setWizardOpen(true)}
        cropping={cropping || wizard}
      />
      {message && (
        <p className={`status ${io.status.kind === "error" ? "status-error" : ""}`} role="status">
          {message}
        </p>
      )}
      {wizard ? (
        <WizardScreen ws={ws} onOpen={io.openDialog} onSave={io.saveAsNew} onClose={() => setWizardOpen(false)} />
      ) : cropping ? (
        <CropScreen ws={ws} startKey={cropKey} onDone={() => setCropKey(null)} />
      ) : ws.pages.length > 0 ? (
        <main className="grid-wrap">
          <p className="doc-title">
            {ws.sources.map((s) => s.file.name).join(" + ")} · {t.pages(ws.pages.length)}
            {count > 0 && ` · ${t.selectedCount(count)}`}
          </p>
          <PageGrid ws={ws} />
        </main>
      ) : (
        <main className="empty">
          <p>{t.empty}</p>
          <p className="muted">{t.dropHint}</p>
        </main>
      )}
      <SplitDialog
        open={splitOpen}
        pageCount={ws.pages.length}
        onCancel={() => setSplitOpen(false)}
        onSplit={(groups) => {
          setSplitOpen(false);
          void io.split(groups);
        }}
      />
    </div>
  );
}
