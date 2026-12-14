import { useEffect, useState } from "react";
import { DocumentPane } from "./components/DocumentPane";
import { HelpDialog } from "./components/HelpDialog";
import { McpDialog } from "./components/McpDialog";
import { usePasswordPrompt } from "./components/security/PasswordPrompt";
import { Toolbar } from "./components/Toolbar";
import { SettingsDialog } from "./components/SettingsDialog";
import { UpdateDialog } from "./components/update/UpdateDialog";
import { canUpdate } from "./platform/updates";
import { useUpdateCheck } from "./state/useUpdateCheck";
import { useSettings } from "./state/settings-context";
import { Tooltip } from "./components/ui/Tooltip";
import { PaneActiveContext, TopBarContext } from "./components/ui/top-bar";
import { useMessages } from "./i18n/context";
import { useMcp } from "./mcp/useMcp";
import { hasOcr } from "./platform/ocr";
import { hasWindows, newWindow } from "./platform/windows";
import { buildMenus, type HelpPage } from "./state/menu-commands";
import type { Doc } from "./state/useDocument";
import { useDocWindow } from "./state/useDocWindow";
import { isMac } from "./platform/menu";
import { hasMenu, useMenuBar } from "./state/useMenuBar";
import { useSplit } from "./state/useSplit";
import "./App.css";

const isTyping = (e: KeyboardEvent) =>
  e.target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(e.target.tagName);

/**
 * Keys for the focused document. With the native menu, its accelerators
 * (undo, redo, select all, zoom) come through the menu, so only Delete and Escape
 * are handled here; in a browser all of them are. Tools handle their own keys.
 */
/** Cmd/Ctrl with these keys zooms the page view (with the native menu, its accelerators do). */
const ZOOM_KEYS: Readonly<Record<string, 1 | -1>> = { "=": 1, "+": 1, "-": -1 };

function useShortcuts(doc: Doc, menuKeys: boolean) {
  const { ws } = doc;
  const onPages = !doc.inTool;
  const enabled = doc.screen.kind !== "wizard";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Synthetic keys (ending a page drag that left the window) are not the user's.
      if (!e.isTrusted) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      // The webview's own Ctrl+P would print the app's screen: always use ours (the menu's when there is one).
      if (mod && key === "p") {
        e.preventDefault();
        if (!menuKeys && ws.pages.length > 0 && !doc.busy && enabled) doc.io.print();
        return;
      }
      if (!enabled || isTyping(e)) return;
      if (!menuKeys && mod && key === "z" && e.shiftKey) void ws.redo();
      else if (!menuKeys && mod && (key === "z" || key === "y")) void (key === "z" ? ws.undo() : ws.redo());
      else if (!onPages) return;
      else if ((key === "delete" || key === "backspace") && ws.selection.keys.size > 0) void ws.remove();
      else if (!menuKeys && mod && key === "a") ws.selectAll();
      else if (!menuKeys && mod && ZOOM_KEYS[key] && doc.views.view.sidebar) doc.views.zoom(ZOOM_KEYS[key]);
      else if (key === "escape") ws.clearSelection();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ws, onPages, enabled, menuKeys, doc.views, doc.busy, doc.io]);
}

/** Cmd/Ctrl+A in a text field selects its text, not the pages. */
function selectAllOr(selectPages: () => void) {
  return () => {
    const el = document.activeElement;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.select();
    else selectPages();
  };
}

export default function App() {
  const t = useMessages();
  const passwordPrompt = usePasswordPrompt();
  const split = useSplit(t, passwordPrompt.ask);
  const doc = split.active;
  const [first] = split.docs;
  const mcp = useMcp(doc.ws, doc.io, t);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [help, setHelp] = useState<HelpPage | null>(null);
  const { settings, change: changeSettings } = useSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const updates = useUpdateCheck();
  const toggleLabels = () => changeSettings({ labels: !settings.labels });
  const [topBar, setTopBar] = useState<HTMLDivElement | null>(null);
  const openNewWindow = hasWindows ? () => void newWindow().catch(doc.io.reportError) : undefined;
  useShortcuts(doc, hasMenu);

  const names = split.docs
    .flatMap((d) => (d.io.movedOn && d.io.workingName ? [d.io.workingName] : d.ws.sources.map((s) => s.file.name)))
    .join(" + ");
  useDocWindow({ names, add: first.io.add, onDrop: split.onDrop, appName: t.appName, menuKeys: hasMenu, onError: first.io.reportError });

  const menus = buildMenus(t, doc, {
    newWindow: openNewWindow,
    openNewWindow: hasWindows ? doc.io.openInNewWindow : undefined,
    openMcp: mcp.available ? () => setMcpOpen(true) : undefined,
    ocr: hasOcr,
    split: split.split,
    toggleSplit: split.toggle,
    openHelp: setHelp,
    labels: settings.labels,
    toggleLabels,
    openSettings: () => setSettingsOpen(true),
    settingsInAppMenu: isMac,
  }).map((m) => ({ ...m, items: m.items.map((i) => (i !== "-" && i.id === "select-all" ? { ...i, run: selectAllOr(i.run) } : i)) }));
  useMenuBar(menus, t.appName, t.menuWindow, doc.io.reportError);

  const pane = (index: 0 | 1) => (
    <PaneActiveContext.Provider key={index} value={!split.split || split.activeIndex === index}>
    <DocumentPane
      doc={split.docs[index]}
      paneId={String(index)}
      active={split.split ? split.activeIndex === index : undefined}
      onFocus={() => split.setActiveIndex(index)}
      onSendPages={split.split ? split.sendPages(index) : undefined}
      onClose={split.split && index === 1 ? split.toggle : undefined}
    />
    </PaneActiveContext.Provider>
  );

  return (
    <TopBarContext.Provider value={topBar}>
    <div className="app">
        <Toolbar
          ws={doc.ws}
          busy={doc.busy}
          onOpen={doc.io.openDialog}
          onOpenNew={hasWindows ? doc.io.openInNewWindow : undefined}
          onInsert={doc.io.insertDialog}
          panelOpen={doc.views.panelOpen}
          onTogglePanel={doc.views.togglePanel}
          onNewWindow={openNewWindow}
          onSave={doc.io.saveAs}
          onOverwrite={() => void doc.confirmOverwrite()}
          onPrint={doc.io.print}
          mode={doc.screen.kind}
          onMode={doc.setMode}
          onMcp={mcp.available ? () => setMcpOpen(true) : undefined}
          mcpOn={mcp.enabled}
          splitOn={split.split}
          onSplitView={split.toggle}
          onSettings={() => setSettingsOpen(true)}
          onHelp={() => setHelp("manual")}
          onZoom={doc.views.view.sidebar ? doc.views.zoom : undefined}
          zoom={doc.views.view.zoom}
          cropping={doc.inTool}
        />
        <div ref={setTopBar} className="top-bar" />
        <div className={`panes ${split.split ? "panes-split" : ""}`}>
          {pane(0)}
          {split.split && pane(1)}
        </div>
        {passwordPrompt.dialog}
        <McpDialog open={mcpOpen} mcp={mcp} onClose={() => setMcpOpen(false)} />
        <HelpDialog page={help} onClose={() => setHelp(null)} />
        <SettingsDialog
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onMcp={mcp.available ? () => setMcpOpen(true) : undefined}
          onCheckUpdates={canUpdate ? () => void updates.checkNow() : undefined}
        />
        <UpdateDialog state={updates.state} onClose={updates.close} />
        <Tooltip />
    </div>
    </TopBarContext.Provider>
  );
}
