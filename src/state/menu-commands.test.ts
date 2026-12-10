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
    io: { openDialog: noop, saveAsNew: noop, exportSelection: noop },
    views: { view: DEFAULT_VIEW, setView: noop, zoom: noop, page: noop },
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

const app = { ocr: true, split: false, toggleSplit: noop, labels: false, toggleLabels: noop, openHelp: noop };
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
    expect(find(doc, "sidebar")?.checked).toBe(DEFAULT_VIEW.sidebar);
    expect(find(doc, "split-view")?.checked).toBe(false);
  });

  it("opens files when empty and adds them otherwise", () => {
    expect(find(fakeDoc(0, 0), "open")?.label).toBe(en.open);
    expect(find(fakeDoc(2, 0), "open")?.label).toBe(en.addFiles);
    expect(find(fakeDoc(0, 0), "save-new")?.enabled).toBe(false);
  });

  it("changes its signature only when something shown changes", () => {
    const a = menuSignature(buildMenus(en, fakeDoc(3, 1), app));
    expect(menuSignature(buildMenus(en, fakeDoc(3, 1), app))).toBe(a);
    expect(menuSignature(buildMenus(en, fakeDoc(3, 0), app))).not.toBe(a);
  });
});
