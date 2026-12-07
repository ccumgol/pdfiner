import { ask } from "@tauri-apps/plugin-dialog";
import { PageThumb } from "./components/PageThumb";
import { useMessages } from "./i18n/context";
import { useDocument, type Status } from "./state/useDocument";
import type { Messages } from "./i18n/messages";
import "./App.css";

function statusText(t: Messages, status: Status): string | null {
  switch (status.kind) {
    case "busy":
      return t.loading;
    case "saved":
      return t.saved(status.path);
    case "error":
      return status.action === "open" ? t.errorOpen(status.message) : t.errorSave(status.message);
    default:
      return null;
  }
}

export default function App() {
  const t = useMessages();
  const d = useDocument();
  const busy = d.status.kind === "busy";

  const confirmOverwrite = async () => {
    if (!d.doc) return;
    const ok = await ask(t.confirmOverwrite(d.doc.file.name), {
      title: t.confirmOverwriteTitle,
      kind: "warning",
    });
    if (ok) await d.overwrite();
  };

  const message = statusText(t, d.status);

  return (
    <div className="app">
      <header className="toolbar">
        <strong className="brand">{t.appName}</strong>
        <button onClick={d.open} disabled={busy}>{t.open}</button>
        <button onClick={d.saveAsNew} disabled={!d.doc || busy}>{t.saveAsNew}</button>
        <button onClick={confirmOverwrite} disabled={!d.doc || busy}>{t.overwrite}</button>
        <span className="spacer" />
        <button onClick={d.undo} disabled={!d.canUndo || busy}>{t.undo}</button>
        <button onClick={d.redo} disabled={!d.canRedo || busy}>{t.redo}</button>
      </header>

      {message && (
        <p className={`status ${d.status.kind === "error" ? "status-error" : ""}`} role="status">
          {message}
        </p>
      )}

      {d.doc ? (
        <main className="grid-wrap">
          <p className="doc-title">
            {d.doc.file.name} · {t.pages(d.doc.pages.length)}
          </p>
          <div className="grid">
            {d.doc.pages.map((page) => (
              <PageThumb key={page.index} engine={d.engine} docId={d.doc!.docId} page={page} />
            ))}
          </div>
        </main>
      ) : (
        <main className="empty">{t.empty}</main>
      )}
    </div>
  );
}
