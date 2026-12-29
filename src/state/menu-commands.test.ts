import { describe, expect, it } from "vitest";
import { en } from "../i18n/messages";
import { DEFAULT_VIEW } from "../model/view";
import { allCommands, buildMenus, menuSignature, type Command, type MenuApp } from "./menu-commands";
import { pageContextMenu } from "./page-commands";
import type { Doc } from "./useDocument";

const noop = () => undefined;

/** Just enough of a document for the menus. */
function fakeDoc(pages: number, selected: number, inTool = false, annots = true): Doc {
  const keys = new Set(Array.from({ length: selected }, (_, i) => `k${i}`));
  return {
    ws: { pages: Array.from({ length: pages }), selection: { keys }, canUndo: true, canRedo: false, undo: noop, redo: noop, selectAll: noop, clearSelection: noop, rotate: noop, duplicate: noop, remove: noop, moveTo: noop },
    io: { openDialog: noop, insertDialog: noop, saveAs: noop, exportSelection: noop, extractSelection: noop, exportEach: noop, selectionInNewWindow: noop },
    clipboard: { full: false, copy: noop, cut: noop, paste: noop },
    printSelection: noop,
    askSelectedPictures: noop,
    print: noop,
    zoom: pages > 0 ? { level: 1, step: noop } : null,
    views: { view: DEFAULT_VIEW, setView: noop, zoom: noop, toolZoom: { level: 1, step: noop, by: noop, reset: noop }, page: noop, togglePanel: noop, toggleProps: noop, stepThumbs: noop, thumbPx: 152, shown: { annots, signed: true }, toggleShown: noop },
    find: { open: false, count: 0, show: noop, next: noop, prev: noop },
    ocr: { start: noop, state: { kind: "idle" } },
    busy: false,
    inTool,
    crop: noop,
    annotate: noop,
    wizard: noop,
    setDialog: noop,
    confirmOverwrite: noop,
  } as unknown as Doc;
}

const app = { ocr: true, split: false, toggleSplit: noop, labels: false, toggleLabels: noop, openHelp: noop, openSettings: noop };
const find = (doc: Doc, id: string, withApp: MenuApp = app) =>
  buildMenus(en, doc, withApp)
    .flatMap((m) => m.items)
    .find((i): i is Command => i !== "-" && i.id === id);

describe("the menu bar", () => {
  it("turns page commands on only with a selection", () => {
    expect(find(fakeDoc(3, 0), "rotate-left")?.enabled).toBe(false);
    expect(find(fakeDoc(3, 2), "rotate-left")?.enabled).toBe(true);
    expect(find(fakeDoc(3, 2, true), "rotate-left")?.enabled).toBe(false);
  });

  it("shows and hides the properties panel, except in split view", () => {
    expect(find(fakeDoc(2, 0), "props")).toMatchObject({ enabled: true, checked: true });
    expect(find(fakeDoc(2, 0), "props", { ...app, split: true })?.enabled).toBe(false);
  });

  it("follows undo, view and split state", () => {
    const doc = fakeDoc(3, 0);
    expect(find(doc, "undo")?.enabled).toBe(true);
    expect(find(doc, "redo")?.enabled).toBe(false);
    expect(find(doc, "panel")?.checked).toBe(DEFAULT_VIEW.panel);
    expect(find(doc, "grid")?.checked).toBe(!DEFAULT_VIEW.sidebar);
    expect(find(doc, "split-view")?.checked).toBe(false);
  });

  it("checks Show Annotations while they are shown, and offers it only on the page view", () => {
    expect(find(fakeDoc(2, 0), "annots")).toMatchObject({ enabled: true, checked: true });
    expect(find(fakeDoc(2, 0, false, false), "annots")?.checked).toBe(false);
    expect(find(fakeDoc(2, 0, false, false), "signed")?.checked).toBe(true);
    expect(find(fakeDoc(2, 0, true), "annots")?.enabled).toBe(false);
  });

  it("zooms the pages and the open tool, but nothing without a document", () => {
    expect(find(fakeDoc(2, 0), "zoom-in")?.enabled).toBe(true);
    expect(find(fakeDoc(2, 0, true), "zoom-in")?.enabled).toBe(true);
    expect(find(fakeDoc(2, 0, true), "fit-page")).toMatchObject({ enabled: true, checked: true });
    expect(find(fakeDoc(0, 0), "zoom-in")?.enabled).toBe(false);
  });

  it("finds text on the page view, and goes on only with something found", () => {
    expect(find(fakeDoc(2, 0), "find")).toMatchObject({ enabled: true, accel: "CmdOrCtrl+F" });
    expect(find(fakeDoc(0, 0), "find")?.enabled).toBe(false);
    expect(find(fakeDoc(2, 0, true), "find")?.enabled).toBe(false);
    expect(find(fakeDoc(2, 0), "find-next")?.enabled).toBe(false);
    const doc = { ...fakeDoc(2, 0), find: { open: true, count: 2, show: noop, next: noop, prev: noop } } as unknown as Doc;
    expect(find(doc, "find-next")?.enabled).toBe(true);
  });

  it("offers a copy to send once a document is open", () => {
    expect(find(fakeDoc(0, 0), "final")?.enabled).toBe(false);
    expect(find(fakeDoc(1, 0), "final")).toMatchObject({ enabled: true, label: en.finalSave });
  });

  it("opens into this window when empty, else a new one, and inserts only into a document", () => {
    const newWindow = () => "new";
    const withWindows = { ...app, openNewWindow: newWindow };
    const open = (pages: number, a = app) => buildMenus(en, fakeDoc(pages, 0), a).flatMap((m) => m.items).find((i): i is Command => i !== "-" && i.id === "open");
    expect(open(0)?.label).toBe(en.open);
    expect(open(2, withWindows)?.run).toBe(newWindow);
    expect(open(2)?.enabled).toBe(false);
    expect(find(fakeDoc(0, 0), "insert")?.enabled).toBe(false);
    expect(find(fakeDoc(2, 0), "insert")?.label).toBe(en.insertFiles);
    expect(find(fakeDoc(0, 0), "save-new")?.enabled).toBe(false);
  });

  it("offers Export as Pictures once a document is open", () => {
    expect(find(fakeDoc(0, 0), "pictures")?.enabled).toBe(false);
    expect(find(fakeDoc(2, 0), "pictures")).toMatchObject({ enabled: true, label: en.exportPictures });
  });

  it("offers Print with Ctrl+P once a document is open", () => {
    expect(find(fakeDoc(0, 0), "print")?.enabled).toBe(false);
    expect(find(fakeDoc(2, 0), "print")).toMatchObject({ enabled: true, label: en.print, accel: "CmdOrCtrl+P" });
  });

  it("keeps the scan clean-up wizard in the File menu", () => {
    const [file, , , , tools] = buildMenus(en, fakeDoc(2, 0), app);
    const ids = (m: typeof file) => m.items.map((i) => (i === "-" ? "-" : i.id));
    expect(ids(file)).toContain("wizard");
    expect(ids(tools)).not.toContain("wizard");
    expect(ids(file)).not.toContain("open-new");
  });

  it("puts Settings in the macOS app menu, else at the end of Tools", () => {
    const ids = (sections: ReturnType<typeof buildMenus>) => sections.map((m) => [m.appMenu ?? false, m.items.map((i) => (i === "-" ? "-" : i.id))]);
    const mac = buildMenus(en, fakeDoc(1, 0), { ...app, settingsInAppMenu: true });
    expect(ids(mac)[0]).toEqual([true, ["settings"]]);
    const win = buildMenus(en, fakeDoc(1, 0), app);
    expect(win.some((m) => m.appMenu)).toBe(false);
    expect(win[4].items.at(-1)).toMatchObject({ id: "settings", accel: "CmdOrCtrl+," });
  });

  it("lists recent files in the File menu, with the folder where names repeat", () => {
    const opened: string[] = [];
    const file = (folder: string, name: string) => ({ path: `/${folder}/${name}`, name, folder });
    const recent = { files: [file("a", "x.pdf"), file("b", "x.pdf"), file("b", "y.pdf")], open: (p: string) => void opened.push(p), clear: noop };
    const menu = find(fakeDoc(0, 0), "recent", { ...app, recent });
    expect(menu?.items?.map((i) => (i === "-" ? "-" : i.label))).toEqual(["x.pdf — a", "x.pdf — b", "y.pdf", "-", en.recentClear]);
    allCommands(menu?.items ?? [])[1].run();
    expect(opened).toEqual(["/b/x.pdf"]);
    expect(find(fakeDoc(0, 0), "recent", { ...app, recent: { ...recent, files: [] } })?.enabled).toBe(false);
    expect(find(fakeDoc(0, 0), "recent")).toBeUndefined();
  });

  it("changes its signature when a submenu changes", () => {
    const withFiles = (names: string[]) => menuSignature(buildMenus(en, fakeDoc(1, 0), { ...app, recent: { files: names.map((name) => ({ path: name, name, folder: "" })), open: noop, clear: noop } }));
    expect(withFiles(["a.pdf"])).not.toBe(withFiles(["b.pdf"]));
  });

  it("changes its signature only when something shown changes", () => {
    const a = menuSignature(buildMenus(en, fakeDoc(3, 1), app));
    expect(menuSignature(buildMenus(en, fakeDoc(3, 1), app))).toBe(a);
    expect(menuSignature(buildMenus(en, fakeDoc(3, 0), app))).not.toBe(a);
  });
});

describe("the menu of the right mouse button", () => {
  const item = (doc: Doc, id: string) => allCommands(pageContextMenu(en, doc)).find((c) => c.id === id);

  it("has everything that can be done with the selected pages", () => {
    const ids = allCommands(pageContextMenu(en, fakeDoc(3, 1))).map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["rotate-left", "rotate-half", "page-cut", "page-copy", "page-paste", "duplicate", "move-first", "move-last", "delete", "page-extract", "page-window", "export-one", "export-each", "export-pictures", "page-print"]));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("offers Paste only once pages were copied", () => {
    expect(item(fakeDoc(3, 1), "page-paste")?.enabled).toBe(false);
    const doc = { ...fakeDoc(3, 0), clipboard: { full: true, copy: noop, cut: noop, paste: noop } } as unknown as Doc;
    expect(item(doc, "page-paste")?.enabled).toBe(true);
  });

  it("neither moves nor separates every page of the document", () => {
    expect(item(fakeDoc(3, 1), "move-first")?.enabled).toBe(true);
    expect(item(fakeDoc(3, 3), "move-first")?.enabled).toBe(false);
    expect(item(fakeDoc(3, 3), "page-extract")?.enabled).toBe(false);
  });

  it("leaves out what the device cannot do", () => {
    const base = fakeDoc(3, 1);
    const doc = { ...base, io: { ...base.io, selectionInNewWindow: undefined }, printSelection: undefined } as unknown as Doc;
    expect(item(doc, "page-window")).toBeUndefined();
    expect(item(doc, "page-print")).toBeUndefined();
  });
});
