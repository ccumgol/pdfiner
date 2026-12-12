// The menu bar's commands (M11-3), built from the document that has focus.
// The same list drives the native menu (platform/menu.ts) on macOS and
// Windows; accelerators use Tauri's "CmdOrCtrl+…" form.
import type { Messages } from "../i18n/messages";
import { canZoom, type ViewSettings } from "../model/view";
import type { Doc } from "./useDocument";

export type Command = {
  readonly id: string;
  readonly label: string;
  readonly accel?: string;
  readonly enabled: boolean;
  /** Present for check items. */
  readonly checked?: boolean;
  readonly run: () => void;
};
export type MenuItemSpec = Command | "-";
export type MenuSection = {
  readonly title: string;
  readonly items: readonly MenuItemSpec[];
  /** Goes into the macOS app menu (named after the app) instead of a menu of its own. */
  readonly appMenu?: boolean;
};

/** App-wide pieces the menus need besides the focused document. */
export type MenuApp = {
  newWindow?: () => void;
  openNewWindow?: () => void;
  openMcp?: () => void;
  ocr: boolean;
  split: boolean;
  toggleSplit: () => void;
  /** Opens the manual or the licenses (Help menu). */
  openHelp: (page: HelpPage) => void;
  /** "Show Button Names" is on. */
  labels: boolean;
  toggleLabels: () => void;
  openSettings: () => void;
  /** Settings… goes into the macOS app menu instead of Tools. */
  settingsInAppMenu?: boolean;
};

/** Settings…: macOS keeps it in the app menu (see platform/menu.ts), Windows at the end of Tools. */
export const settingsCommand = (t: Messages, app: MenuApp): Command => cmd("settings", t.settings, app.openSettings, true, "CmdOrCtrl+,");

const cmd = (id: string, label: string, run: () => void, enabled = true, accel?: string): Command => ({ id, label, run, enabled, accel });
const check = (id: string, label: string, checked: boolean, run: () => void, enabled = true, accel?: string): Command => ({
  ...cmd(id, label, run, enabled, accel),
  checked,
});

function fileMenu(t: Messages, doc: Doc, app: MenuApp): MenuSection {
  const { io } = doc;
  const has = doc.ws.pages.length > 0;
  const idle = !doc.busy;
  const items: MenuItemSpec[] = [
    ...(app.newWindow ? [cmd("new-window", t.newWindow, app.newWindow, true, "CmdOrCtrl+N")] : []),
    // A window holds one document: with one open, Open goes to a new window
    // (where there are windows) and Insert adds pages to this one.
    cmd("open", t.open, has && app.openNewWindow ? app.openNewWindow : io.openDialog, idle && (!has || !!app.openNewWindow), "CmdOrCtrl+O"),
    cmd("insert", t.insertFiles, io.insertDialog, has && idle, "CmdOrCtrl+Shift+I"),
    "-",
    cmd("wizard", t.wizard, doc.wizard, !doc.inTool),
    "-",
    cmd("save-new", t.saveAs, io.saveAs, has && idle, "CmdOrCtrl+S"),
    cmd("overwrite", t.overwrite, () => void doc.confirmOverwrite(), has && idle),
    cmd("export", t.exportSelection, io.exportSelection, doc.ws.selection.keys.size > 0 && idle, "CmdOrCtrl+E"),
    cmd("split", t.split, () => doc.setDialog("split"), has && idle),
    cmd("pictures", t.exportPictures, () => doc.setDialog("pictures"), has && idle),
    cmd("protect", t.protect, () => doc.setDialog("protect"), has && idle),
    "-",
    cmd("print", t.print, io.print, has && idle, "CmdOrCtrl+P"),
  ];
  return { title: t.menuFile, items };
}

function editMenu(t: Messages, doc: Doc): MenuSection {
  const { ws } = doc;
  const pages = !doc.inTool && ws.pages.length > 0;
  return {
    title: t.menuEdit,
    items: [
      cmd("undo", t.undo, () => void ws.undo(), ws.canUndo && !doc.busy, "CmdOrCtrl+Z"),
      cmd("redo", t.redo, () => void ws.redo(), ws.canRedo && !doc.busy, "CmdOrCtrl+Shift+Z"),
      "-",
      cmd("select-all", t.menuSelectAll, ws.selectAll, pages, "CmdOrCtrl+A"),
      cmd("deselect", t.menuDeselect, ws.clearSelection, pages && ws.selection.keys.size > 0),
    ],
  };
}

function viewMenu(t: Messages, doc: Doc, app: MenuApp): MenuSection {
  const { view, setView, zoom, page, togglePanel } = doc.views;
  const on = !doc.inTool && doc.ws.pages.length > 0;
  const paged = on && view.sidebar;
  const set = (change: Partial<ViewSettings>) => () => setView(change);
  return {
    title: t.menuView,
    items: [
      check("panel", t.viewPanel, view.sidebar && view.panel, togglePanel, on, "CmdOrCtrl+Alt+S"),
      check("grid", t.viewGrid, !view.sidebar, set({ sidebar: !view.sidebar }), on, "CmdOrCtrl+Alt+G"),
      "-",
      cmd("zoom-in", t.viewZoomIn, () => zoom(1), paged && canZoom(view.zoom, 1), "CmdOrCtrl+="),
      cmd("zoom-out", t.viewZoomOut, () => zoom(-1), paged && canZoom(view.zoom, -1), "CmdOrCtrl+-"),
      check("fit-page", t.viewFitPage, view.fit === "page" && view.zoom === 1, set({ fit: "page", zoom: 1 }), paged, "CmdOrCtrl+0"),
      check("fit-width", t.viewFitWidth, view.fit === "width" && view.zoom === 1, set({ fit: "width", zoom: 1 }), paged, "CmdOrCtrl+9"),
      check("continuous", t.viewContinuous, view.continuous, set({ continuous: !view.continuous }), paged),
      check("two-up", t.viewTwoUp, view.twoUp, set({ twoUp: !view.twoUp }), paged),
      "-",
      cmd("prev", t.viewPrev, () => page(-1), paged),
      cmd("next", t.viewNext, () => page(1), paged),
      "-",
      check("split-view", t.menuSplitView, app.split, app.toggleSplit, true, "CmdOrCtrl+Alt+D"),
      check("show-labels", t.viewLabels, app.labels, app.toggleLabels),
    ],
  };
}

function pageMenu(t: Messages, doc: Doc): MenuSection {
  const { ws } = doc;
  const some = !doc.inTool && ws.selection.keys.size > 0;
  return {
    title: t.menuPage,
    items: [
      cmd("rotate-left", t.rotateLeft, () => void ws.rotate(-90), some, "CmdOrCtrl+["),
      cmd("rotate-right", t.rotateRight, () => void ws.rotate(90), some, "CmdOrCtrl+]"),
      cmd("duplicate", t.duplicate, () => void ws.duplicate(), some, "CmdOrCtrl+D"),
      cmd("delete", t.delete, () => void ws.remove(), some),
    ],
  };
}

function toolsMenu(t: Messages, doc: Doc, app: MenuApp): MenuSection {
  const ready = !doc.inTool && doc.ws.pages.length > 0;
  const items: MenuItemSpec[] = [
    cmd("crop", t.crop, doc.crop, ready, "CmdOrCtrl+K"),
    cmd("annotate", t.annotate, doc.annotate, ready, "CmdOrCtrl+Shift+A"),
    ...(app.ocr ? [cmd("ocr", t.ocrButton, () => void doc.ocr.start(), ready && doc.ocr.state.kind !== "running")] : []),
    ...(app.openMcp ? ["-" as const, cmd("mcp", t.mcpButton, app.openMcp)] : []),
    ...(app.settingsInAppMenu ? [] : ["-" as const, settingsCommand(t, app)]),
  ];
  return { title: t.menuTools, items };
}

export type HelpPage = "manual" | "licenses";

function helpMenu(t: Messages, app: MenuApp): MenuSection {
  return {
    title: t.menuHelp,
    items: [cmd("help-manual", t.helpManual, () => app.openHelp("manual")), cmd("help-licenses", t.helpLicenses, () => app.openHelp("licenses"))],
  };
}

export function buildMenus(t: Messages, doc: Doc, app: MenuApp): MenuSection[] {
  const appItems: MenuSection[] = app.settingsInAppMenu ? [{ title: t.appName, items: [settingsCommand(t, app)], appMenu: true }] : [];
  return [...appItems, fileMenu(t, doc, app), editMenu(t, doc), viewMenu(t, doc, app), pageMenu(t, doc), toolsMenu(t, doc, app), helpMenu(t, app)];
}

/** Changes when anything shown in the menus changes (labels, enabled, checked). */
export const menuSignature = (menus: readonly MenuSection[]) =>
  menus
    .map((m) => m.title + m.items.map((i) => (i === "-" ? "-" : `${i.id}:${i.label}:${+i.enabled}:${i.checked ?? ""}`)).join(","))
    .join("|");
