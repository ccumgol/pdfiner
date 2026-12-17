// The menu bar's commands (M11-3), built from the document that has focus.
// The same list drives the native menu (platform/menu.ts) on macOS and
// Windows; accelerators use Tauri's "CmdOrCtrl+…" form.
import type { Messages } from "../i18n/messages";
import { canZoom, type ViewSettings } from "../model/view";
import type { Doc } from "./useDocument";
import type { RecentFile } from "../platform/recent";
import type { Recent } from "./useRecent";

export type Command = {
  readonly id: string;
  readonly label: string;
  readonly accel?: string;
  readonly enabled: boolean;
  /** Present for check items. */
  readonly checked?: boolean;
  readonly run: () => void;
  /** Present for a submenu: its own commands ("run" does nothing). */
  readonly items?: readonly MenuItemSpec[];
};
export type MenuItemSpec = Command | "-";

/** Every command of the menus, also those in submenus. */
export const allCommands = (items: readonly MenuItemSpec[]): Command[] =>
  items.flatMap((i) => (i === "-" ? [] : [i, ...allCommands(i.items ?? [])]));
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
  /** Files opened lately (absent in a browser). */
  recent?: Recent;
  /** Shows what this version added (absent when there is nothing to tell). */
  showNews?: () => void;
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

/** "Open Recent" with the files and a way to empty the list. */
function recentMenu(t: Messages, recent: Recent, idle: boolean): Command {
  const names = recent.files.map((f) => f.name);
  // Files of the same name are told apart by their folder.
  const label = (f: RecentFile) => (names.filter((n) => n === f.name).length > 1 ? `${f.name} — ${f.folder}` : f.name);
  const items: MenuItemSpec[] = [
    ...recent.files.map((f) => cmd(`recent:${f.path}`, label(f), () => recent.open(f.path), idle)),
    "-",
    cmd("recent-clear", t.recentClear, recent.clear),
  ];
  return { ...cmd("recent", t.recentMenu, () => undefined, recent.files.length > 0), items: recent.files.length > 0 ? items : [] };
}

function fileMenu(t: Messages, doc: Doc, app: MenuApp): MenuSection {
  const { io } = doc;
  const has = doc.ws.pages.length > 0;
  const idle = !doc.busy;
  const items: MenuItemSpec[] = [
    ...(app.newWindow ? [cmd("new-window", t.newWindow, app.newWindow, true, "CmdOrCtrl+N")] : []),
    // A window holds one document: with one open, Open goes to a new window
    // (where there are windows) and Insert adds pages to this one.
    cmd("open", t.open, has && app.openNewWindow ? app.openNewWindow : io.openDialog, idle && (!has || !!app.openNewWindow), "CmdOrCtrl+O"),
    ...(app.recent ? [recentMenu(t, app.recent, idle)] : []),
    cmd("insert", t.insertFiles, io.insertDialog, has && idle, "CmdOrCtrl+Shift+I"),
    "-",
    cmd("wizard", t.wizard, doc.wizard, !doc.inTool),
    "-",
    cmd("save-new", t.saveAs, io.saveAs, has && idle, "CmdOrCtrl+S"),
    cmd("final", t.finalSave, () => doc.setDialog("final"), has && idle),
    cmd("overwrite", t.overwrite, () => void doc.confirmOverwrite(), has && idle),
    cmd("export", t.exportSelection, io.exportSelection, doc.ws.selection.keys.size > 0 && idle, "CmdOrCtrl+E"),
    cmd("split", t.split, () => doc.setDialog("split"), has && idle),
    cmd("pictures", t.exportPictures, () => doc.setDialog("pictures"), has && idle),
    cmd("protect", t.protect, () => doc.setDialog("protect"), has && idle),
    "-",
    cmd("print", t.print, doc.print, has && idle, "CmdOrCtrl+P"),
  ];
  return { title: t.menuFile, items };
}

/** Opens the find box (menu and view bar). */
export const FIND_KEY = "CmdOrCtrl+F";

function editMenu(t: Messages, doc: Doc): MenuSection {
  const { ws, find } = doc;
  const pages = !doc.inTool && ws.pages.length > 0;
  const found = pages && find.open && find.count > 0;
  return {
    title: t.menuEdit,
    items: [
      cmd("undo", t.undo, () => void ws.undo(), ws.canUndo && !doc.busy, "CmdOrCtrl+Z"),
      cmd("redo", t.redo, () => void ws.redo(), ws.canRedo && !doc.busy, "CmdOrCtrl+Shift+Z"),
      "-",
      cmd("select-all", t.menuSelectAll, ws.selectAll, pages, "CmdOrCtrl+A"),
      cmd("deselect", t.menuDeselect, ws.clearSelection, pages && ws.selection.keys.size > 0),
      "-",
      cmd("find", t.find, find.show, pages, FIND_KEY),
      cmd("find-next", t.findNext, find.next, found, "CmdOrCtrl+G"),
      cmd("find-prev", t.findPrev, find.prev, found, "CmdOrCtrl+Shift+G"),
    ],
  };
}

/** Shows or hides ordinary annotations (menu and view bar). */
export const ANNOTS_KEY = "CmdOrCtrl+Shift+H";

function viewMenu(t: Messages, doc: Doc, app: MenuApp): MenuSection {
  const { view, setView, toolZoom, page, togglePanel, shown, toggleShown } = doc.views;
  const on = !doc.inTool && doc.ws.pages.length > 0;
  const paged = on && view.sidebar;
  const { zoom } = doc;
  const canZoomIn = zoom !== null && canZoom(zoom.level, 1);
  const canZoomOut = zoom !== null && canZoom(zoom.level, -1);
  const zoomedTool = doc.inTool && zoom !== null;
  const set = (change: Partial<ViewSettings>) => () => setView(change);
  return {
    title: t.menuView,
    items: [
      check("panel", t.viewPanel, view.sidebar && view.panel, togglePanel, on, "CmdOrCtrl+Alt+S"),
      check("grid", t.viewGrid, !view.sidebar, set({ sidebar: !view.sidebar }), on, "CmdOrCtrl+Alt+G"),
      check("annots", t.annotsMenu, shown.annots, () => toggleShown("annots"), on, ANNOTS_KEY),
      check("signed", t.signedMenu, shown.signed, () => toggleShown("signed"), on),
      "-",
      cmd("zoom-in", t.viewZoomIn, () => zoom?.step(1), canZoomIn, "CmdOrCtrl+="),
      cmd("zoom-out", t.viewZoomOut, () => zoom?.step(-1), canZoomOut, "CmdOrCtrl+-"),
      check("fit-page", t.viewFitPage, zoomedTool ? zoom.level === 1 : view.fit === "page" && view.zoom === 1, zoomedTool ? toolZoom.reset : set({ fit: "page", zoom: 1 }), paged || zoomedTool, "CmdOrCtrl+0"),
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
    items: [cmd("help-manual", t.helpManual, () => app.openHelp("manual")), cmd("help-licenses", t.helpLicenses, () => app.openHelp("licenses")), ...(app.showNews ? [cmd("whats-new", t.whatsNewMenu, app.showNews)] : [])],
  };
}

export function buildMenus(t: Messages, doc: Doc, app: MenuApp): MenuSection[] {
  const appItems: MenuSection[] = app.settingsInAppMenu ? [{ title: t.appName, items: [settingsCommand(t, app)], appMenu: true }] : [];
  return [...appItems, fileMenu(t, doc, app), editMenu(t, doc), viewMenu(t, doc, app), pageMenu(t, doc), toolsMenu(t, doc, app), helpMenu(t, app)];
}

const signatureOf = (items: readonly MenuItemSpec[]): string =>
  items.map((i) => (i === "-" ? "-" : `${i.id}:${i.label}:${+i.enabled}:${i.checked ?? ""}${i.items ? `(${signatureOf(i.items)})` : ""}`)).join(",");

/** Changes when anything shown in the menus changes (labels, enabled, checked). */
export const menuSignature = (menus: readonly MenuSection[]) => menus.map((m) => m.title + signatureOf(m.items)).join("|");
