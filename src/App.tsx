import { useEffect, useState } from "react";
import { PageGrid } from "./components/PageGrid";
import { SplitDialog } from "./components/SplitDialog";
import { Toolbar } from "./components/Toolbar";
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

/** Delete, Cmd/Ctrl+A, Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z (or Ctrl+Y). */
function useShortcuts(ws: Workspace) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if ((key === "delete" || key === "backspace") && ws.selection.keys.size > 0) void ws.remove();
      else if (mod && key === "a") ws.selectAll();
      else if (mod && key === "z" && e.shiftKey) void ws.redo();
      else if (mod && (key === "z" || key === "y")) void (key === "z" ? ws.undo() : ws.redo());
      else if (key === "escape") ws.clearSelection();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ws]);
}

export default function App() {
  const t = useMessages();
  const ws = useWorkspace();
  const io = useFileActions(ws);
  const [splitOpen, setSplitOpen] = useState(false);
  const busy = io.status.kind === "busy";
  useShortcuts(ws);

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
      />
      {message && (
        <p className={`status ${io.status.kind === "error" ? "status-error" : ""}`} role="status">
          {message}
        </p>
      )}
      {ws.pages.length > 0 ? (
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
