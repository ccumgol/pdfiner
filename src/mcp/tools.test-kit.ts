// A fake app for the MCP tool tests: a page list kept in a variable,
// changed by the same pure edits the app uses.
import { editMarks } from "../model/marks";
import { setOcr } from "../model/ocr";
import { deletePages, duplicatePages, movePages, rotatePages, type PageRef } from "../model/pages";
import { setFieldValue, type FieldInfo } from "../model/forms";
import { setSkews } from "../model/skew";
import { setCrops } from "../model/wizard";
import type { McpContext } from "./tools";

export const page = (key: string, srcIndex: number): PageRef => ({ key, docId: 1, srcIndex, rotation: 0, width: 600, height: 800 });

/** A workspace kept in a variable, with the same pure edits the app uses. */
type Answers = { save?: boolean; skew?: (p: PageRef) => number | null; content?: boolean };

const FIELD: FieldInfo = {
  page: 0, name: "agree", kind: "checkbox", rect: { x: 0, y: 0, width: 10, height: 10 },
  value: "Off", options: [], onState: "Yes", readOnly: false, multiline: false, maxLen: 0,
};

export function fake(count = 3, answers: Answers = {}) {
  let pages: PageRef[] = Array.from({ length: count }, (_, i) => page(`k${i + 1}`, i));
  const saved: string[] = [];
  const ctx: McpContext = {
    pages: () => pages,
    fileName: () => "scan.pdf",
    contentAllowed: () => answers.content ?? true,
    open: async (paths) => {
      const added = paths.map((_, i) => page(`n${i}`, i));
      pages = [...pages, ...added];
      return { added: added.length, skipped: [] };
    },
    rotate: async (keys, delta) => void (pages = rotatePages(pages, keys, delta)),
    remove: async (keys) => void (pages = deletePages(pages, keys)),
    duplicate: async (keys) => void (pages = duplicatePages(pages, keys)),
    move: async (keys, before) => void (pages = movePages(pages, keys, before)),
    setSkews: async (angles) => void (pages = setSkews(pages, angles)),
    setCrops: async (crops) => void (pages = setCrops(pages, crops)),
    detectSkew: async (p) => (answers.skew ? answers.skew(p) : 1.5),
    detectContent: async (p) => (p.srcIndex === 2 ? null : { x: 50, y: 60, width: 400, height: 500 }),
    textLines: async (p) => ({
      lines: p.srcIndex === 0 ? [{ text: "Total due: $40", rect: { x: 72, y: 100, width: 150, height: 14 }, baseline: 111, size: 12, serif: false }] : [],
      scan: false,
    }),
    pageText: async (p) => (p.srcIndex === 0 ? [{ text: "Total due: $40", x: 72, y: 100, w: 150, h: 14 }] : []),
    renderPage: async () => ({ png: new Uint8Array([137, 80, 78, 71]), width: 1000, height: 1333 }),
    recognize: async (p) => (p.srcIndex === 0 ? null : [{ text: "scanned words", x: 10, y: 10, w: 100, h: 12 }]),
    setOcr: async (found) => void (pages = setOcr(pages, found)),
    fields: () => [{ docId: 1, field: FIELD }],
    fillField: async (docId, name, value) => void (pages = setFieldValue(pages, docId, name, value)),
    markPage: async (key, change) => void (pages = editMarks(pages, key, change)),
    stamps: () => [{ id: "s1", name: "Approved", aspect: 2 }],
    stampAsset: async () => "img1",
    undo: async () => undefined,
    save: async (path) => {
      if (answers.save === false) return null;
      saved.push(path);
      return path;
    },
  };
  return { ctx, get: () => pages, saved };
}

