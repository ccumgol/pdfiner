import { describe, expect, it } from "vitest";
import { en } from "../i18n/messages";
import { DEFAULT_VIEW } from "../model/view";
import { buildMenus, menuSignature, type Command } from "./menu-commands";
import type { Doc } from "./useDocument";

const noop = () => undefined;

/** Just enough of a document for the menus. */
function fakeDoc(pages: number, selected: number, inTool = false): Doc {
  const keys = new Set(Array.from({ length: selected }, (_, i) => `k${i}`));
  return {
    ws: { pages: Array.from({ length: pages }), selection: { keys }, canUndo: true, canRedo: false, undo: noop, redo: noop, selectAll: noop, clearSelection: noop, rotate: noop, duplicate: noop, remove: noop },
    io: { openDialog: noop, insertDialog: noop, saveAs: noop, exportSelection: noop, print: noop },
    views: { view: DEFAULT_VIEW, setView: noop, zoom: noop, page: noop, togglePanel: noop },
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
const find = (doc: Doc, id: string) =>
  buildMenus(en, doc, app)
    .flatMap((m) => m.items)
    .find((i): i is Command => i !== "-" && i.id === id);

describe("the menu bar", () => {
  it("turns page commands on only with a selection", () => {
    expect(find(fakeDoc(3, 0), "rotate-left")?.enabled).toBe(false);
    expect(find(fakeDoc(3, 2), "rotate-left")?.enabled).toBe(true);
    expect(find(fakeDoc(3, 2, true), "rotate-left")?.enabled).toBe(false);
  });

  it("follows undo, view and split state", () => {
    const doc = fakeDoc(3, 0);
    expect(find(doc, "undo")?.enabled).toBe(true);
    expect(find(doc, "redo")?.enabled).toBe(false);
    expect(find(doc, "panel")?.checked).toBe(DEFAULT_VIEW.panel);
    expect(find(doc, "grid")?.checked).toBe(!DEFAULT_VIEW.sidebar);
    expect(find(doc, "split-view")?.checked).toBe(false);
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

  it("changes its signature only when something shown changes", () => {
    const a = menuSignature(buildMenus(en, fakeDoc(3, 1), app));
    expect(menuSignature(buildMenus(en, fakeDoc(3, 1), app))).toBe(a);
    expect(menuSignature(buildMenus(en, fakeDoc(3, 0), app))).not.toBe(a);
  });
});
