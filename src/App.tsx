import { useEffect, useState } from "react";
import { CropScreen } from "./components/CropScreen";
import { AnnotateScreen } from "./components/marks/AnnotateScreen";
import { AssetsContext } from "./components/marks/assets-context";
import { PageGrid } from "./components/PageGrid";
import { SplitDialog } from "./components/SplitDialog";
import { Toolbar } from "./components/Toolbar";
import { WizardScreen } from "./components/wizard/WizardScreen";
import { useMessages } from "./i18n/context";
import type { Messages } from "./i18n/messages";
import { confirmDialog } from "./platform/files";
import { hasWindows, newWindow } from "./platform/windows";
import { useDragOut } from "./components/useDragOut";
import { useDocWindow } from "./state/useDocWindow";
import { useOcr } from "./state/useOcr";
import { hasOcr } from "./platform/ocr";
import { OcrStatus } from "./components/OcrStatus";
import { useFileActions, type Status } from "./state/useFileActions";
import { useWorkspace, type Workspace } from "./state/useWorkspace";
import { ProtectDialog } from "./components/security/ProtectDialog";
import { usePasswordPrompt } from "./components/security/PasswordPrompt";
import { McpDialog } from "./components/McpDialog";
import { useMcp } from "./mcp/useMcp";
import "./App.css";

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
      // Synthetic keys (ending a page drag that left the window) are not the user's.
      if (!enabled || isTyping(e) || !e.isTrusted) return;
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
  const passwordPrompt = usePasswordPrompt();
  const ws = useWorkspace(passwordPrompt.ask);
  const io = useFileActions(ws, t);
  const mcp = useMcp(ws, io, t);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [protectOpen, setProtectOpen] = useState(false);
  const [cropKey, setCropKey] = useState<string | null>(null);
  const [annotateKey, setAnnotateKey] = useState<string | null>(null);
  const busy = io.status.kind === "busy";
  const [wizardOpen, setWizardOpen] = useState(false);
  const cropping = cropKey !== null && ws.pages.length > 0;
  const annotating = annotateKey !== null && ws.pages.length > 0;
  const wizard = wizardOpen;
  useShortcuts(ws, !cropping && !annotating && !wizard, !wizard);

  useDocWindow(ws, io.add, t.appName, io.reportError);
  const dragOut = useDragOut(ws, io.composeQuiet, io.reportError);
  const ocr = useOcr(ws, t);
  const recognizing = ocr.state.kind === "running";

  const confirmOverwrite = async () => {
    const name = ws.sources[0]?.file.name;
    if (!name) return;
    const ok = await confirmDialog(t.confirmOverwrite(name), t.confirmOverwriteTitle);
    if (ok) await io.overwrite();
  };

  const message = statusText(t, io.status);
  const count = ws.selection.keys.size;

  return (
    <AssetsContext.Provider value={ws.assets}>
    <div className="app">
      <Toolbar
        ws={ws}
        busy={busy}
        onOpen={io.openDialog}
        onOpenNew={io.openInNewWindow}
        onNewWindow={hasWindows ? () => void newWindow().catch(io.reportError) : undefined}
        onSave={io.saveAsNew}
        onOverwrite={confirmOverwrite}
        onExport={io.exportSelection}
        onSplit={() => setSplitOpen(true)}
        onCrop={() => setCropKey(cropStartKey(ws))}
        onWizard={() => setWizardOpen(true)}
        onAnnotate={() => setAnnotateKey(cropStartKey(ws))}
        onProtect={() => setProtectOpen(true)}
        onOcr={hasOcr ? () => void ocr.start() : undefined}
        ocrBusy={recognizing}
        onMcp={mcp.available ? () => setMcpOpen(true) : undefined}
        mcpOn={mcp.enabled}
        cropping={cropping || wizard || annotating}
      />
      {message && (
        <p className={`status ${io.status.kind === "error" ? "status-error" : ""}`} role="status">
          {message}
        </p>
      )}
      <OcrStatus state={ocr.state} onStop={ocr.stop} onDismiss={ocr.dismiss} />
      {wizard ? (
        <WizardScreen ws={ws} onOpen={io.openDialog} onSave={io.saveAsNew} onClose={() => setWizardOpen(false)} />
      ) : cropping ? (
        <CropScreen ws={ws} startKey={cropKey} onDone={() => setCropKey(null)} />
      ) : annotating ? (
        <AnnotateScreen ws={ws} startKey={annotateKey} onDone={() => setAnnotateKey(null)} />
      ) : ws.pages.length > 0 ? (
        <main className="grid-wrap">
          <p className="doc-title">
            {ws.sources.map((s) => s.file.name).join(" + ")} · {t.pages(ws.pages.length)}
            {count > 0 && ` · ${t.selectedCount(count)}`}
          </p>
          <PageGrid ws={ws} dragOut={hasWindows ? dragOut : undefined} />
        </main>
      ) : (
        <main className="empty">
          <p>{t.empty}</p>
          <p className="muted">{t.dropHint}</p>
        </main>
      )}
      <ProtectDialog
        key={protectOpen ? "open" : "closed"}
        open={protectOpen}
        protection={ws.protection}
        opened={ws.sources}
        onDone={(next) => {
          setProtectOpen(false);
          if (next) ws.setProtection(next);
        }}
      />
      {passwordPrompt.dialog}
      <McpDialog open={mcpOpen} mcp={mcp} onClose={() => setMcpOpen(false)} />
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
    </AssetsContext.Provider>
  );
}
