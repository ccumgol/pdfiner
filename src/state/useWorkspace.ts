// The workspace: open source files, the page list built from them, the
// selection, and undo history. Page edits are undoable; file I/O lives in
// useFileActions.
import { addBookmark, removeBookmark, updateBookmark } from "../model/outline";
import { toggleTag, type PageTag } from "../model/page-tags";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { canRedo, canUndo, emptyHistory, execute, redo, undo, type History } from "../commands/history";
import { PdfEngine } from "../engine/client";
import type { DocId } from "../engine/protocol";
import { ThumbnailStore } from "../engine/thumbnails";
import {
  insertPages,
  deletePages,
  duplicatePages,
  moveBeforeKey,
  movePages,
  pagesFromDoc,
  rotatePages,
  type MoveTo,
  type PageRef,
} from "../model/pages";
import { applyFrame, clearCrop, type CropRect } from "../model/crop";
import { editMarks, type Mark } from "../model/marks";
import { boxSelect } from "../model/marquee";
import { setSkews } from "../model/skew";
import { setOcr, type OcrLine } from "../model/ocr";
import { setCrops } from "../model/wizard";
import {
  clickSelect,
  emptySelection,
  pruneSelection,
  selectAll,
  type ClickMods,
  type Selection,
} from "../model/selection";
import type { OpenedFile } from "../platform/files";
import type { FieldInfo } from "../engine/form-ops";
import { setFieldValue } from "../model/forms";
import { KEEP, type Protection } from "../model/protection";
import { isUnsaved } from "../model/unsaved";
import { openFile, type AskPassword } from "./open-file";
import { useAssets } from "./useAssets";

const RENDER_CONCURRENCY = 2;
// ~2 thumbnails per page of a 300-page document; each is a small PNG.
const MAX_CACHED_THUMBS = 600;

export type Source = {
  readonly file: OpenedFile;
  readonly docId: DocId;
  /** Form widgets of the file (empty for most files). */
  readonly fields: readonly FieldInfo[];
  /** The file has an XFA form, which cannot be shown or filled. */
  readonly xfa: boolean;
  /** The password that opened it, kept in memory only (to protect the saved file the same way). */
  readonly password?: string;
};

/** What opening files found that the user should hear about. */
export type AddResult = { readonly added: number; readonly xfa: readonly string[]; readonly skipped: readonly string[] };

export type EditLabel = "add" | "rotate" | "delete" | "duplicate" | "move" | "crop" | "skew" | "mark" | "form" | "ocr" | "outline" | "tag";

export type { Asset } from "./useAssets";

/** What is in the user's file. */
type Saved = { readonly pages: readonly PageRef[]; readonly protection: Protection };
const NOTHING_SAVED: Saved = { pages: [], protection: KEEP };

/** Without a way to ask, protected files are skipped. */
const noPassword: AskPassword = async () => null;

export function useWorkspace(askPassword: AskPassword = noPassword) {
  const engineRef = useRef<PdfEngine | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [pages, setPages] = useState<PageRef[]>([]);
  const [selection, setSelection] = useState<Selection>(emptySelection);
  const [history, setHistory] = useState<History>(emptyHistory);
  // Save option (not an edit): deskewed scans get a new straight image.
  const [resaveImages, setResaveImages] = useState(false);
  // Save option: bake marks into the page instead of keeping annotations.
  const [flattenMarks, setFlattenMarks] = useState(false);
  const { assets, addAsset } = useAssets();
  // Save option: which password the saved file gets (not an edit).
  const [protection, setProtection] = useState<Protection>(KEEP);
  // What the file on disk has: the pages as opened or last saved, and its password choice.
  const [saved, setSaved] = useState<Saved>(NOTHING_SAVED);
  // Refs let async commands read the latest values without stale closures.
  const pagesRef = useRef(pages);
  const historyRef = useRef(history);
  pagesRef.current = pages;
  historyRef.current = history;
  const unsaved = isUnsaved(pages, saved.pages) || (pages.length > 0 && protection !== saved.protection);
  const savedRef = useRef(saved);
  savedRef.current = saved;

  // Started on first use, so a second document pane costs nothing until it opens a file.
  const engine = useCallback((): PdfEngine => {
    engineRef.current ??= PdfEngine.create();
    return engineRef.current;
  }, []);

  const thumbs = useMemo(
    () => new ThumbnailStore(engine, { concurrency: RENDER_CONCURRENCY, maxCached: MAX_CACHED_THUMBS }),
    [engine],
  );

  useEffect(
    () => () => {
      thumbs.clear(); // cached images belong to this engine's doc ids
      engineRef.current?.terminate();
      engineRef.current = null;
    },
    [thumbs],
  );

  const order = useMemo(() => pages.map((p) => p.key), [pages]);

  useEffect(() => {
    setSelection((s) => pruneSelection(s, order));
  }, [order]);

  /** Applies a pure page-list change as one undoable step. */
  const edit = useCallback(async (label: EditLabel, change: (list: PageRef[]) => PageRef[]) => {
    const before = pagesRef.current;
    const after = change(before);
    if (after.length === before.length && after.every((p, i) => p === before[i])) return;
    // Another edit in the same tick must start from this result.
    pagesRef.current = after;
    const next = await execute(historyRef.current, {
      label,
      apply: async () => setPages(after),
      revert: async () => setPages(before),
    });
    historyRef.current = next;
    setHistory(next);
  }, []);

  /**
   * Reads and opens files, then adds their pages (merge) before the page
   * `beforeKey`, or at the end. Opening into an
   * empty workspace starts a new document: it is not an undoable step, so
   * Undo never makes the document disappear. `unsaved`: the pages are in no
   * file of the user's yet (a scan, pages from the other side of split view).
   */
  const addFiles = useCallback(
    async (files: OpenedFile[], beforeKey: string | null = null, { unsaved = false } = {}): Promise<AddResult> => {
      const opened: Source[] = [];
      const added: PageRef[] = [];
      const skipped: string[] = [];
      for (const file of files) {
        const res = await openFile(engine(), file, askPassword);
        if (!res) {
          skipped.push(file.name);
          continue;
        }
        const { doc, password } = res;
        opened.push({ file, docId: doc.docId, fields: doc.fields, xfa: doc.xfa, ...(password === undefined ? {} : { password }) });
        added.push(...pagesFromDoc(doc.docId, doc.pages));
      }
      const result = { added: added.length, xfa: opened.filter((s) => s.xfa).map((s) => s.file.name), skipped };
      if (added.length === 0) return result;
      setSources((s) => [...s, ...opened]);
      if (pagesRef.current.length > 0) {
        await edit("add", (list) => insertPages(list, added, beforeKey));
        return result;
      }
      pagesRef.current = added;
      setPages(added);
      setSaved({ pages: unsaved ? [] : added, protection: KEEP });
      historyRef.current = emptyHistory;
      setHistory(emptyHistory);
      return result;
    },
    [askPassword, edit, engine],
  );

  const keys = selection.keys;
  const rotate = (delta: 90 | -90 | 180) => edit("rotate", (l) => rotatePages(l, keys, delta));
  /** Turns the pages in `targets` by a quarter turn (the paper turns with them). */
  const rotateKeys = (targets: ReadonlySet<string>, delta: 90 | -90) => edit("rotate", (l) => rotatePages(l, targets, delta));
  const remove = () => edit("delete", (l) => deletePages(l, keys));
  const duplicate = () => edit("duplicate", (l) => duplicatePages(l, keys));
  const move = (moving: ReadonlySet<string>, beforeKey: string | null) =>
    edit("move", (l) => movePages(l, moving, beforeKey));
  /** Moves the selected pages one place, or to the start or the end. */
  const moveTo = (to: MoveTo) => move(keys, moveBeforeKey(order, keys, to));

  /** Applies a crop frame (display space, drawn on `currentKey`) to `targets`. */
  const cropPages = (targets: ReadonlySet<string>, currentKey: string, frame: CropRect, mirror: boolean) =>
    edit("crop", (l) => applyFrame(l, targets, currentKey, frame, mirror));
  const uncropPages = (targets: ReadonlySet<string>) => edit("crop", (l) => clearCrop(l, targets));
  /** Sets each page's crop (unrotated page space; undefined removes it) as one undoable step. */
  const setCropMap = (crops: ReadonlyMap<string, CropRect | undefined>) => edit("crop", (l) => setCrops(l, crops));
  /** Sets deskew angles (degrees, clockwise) per page key, as one undoable step. */
  const skewPages = (angles: ReadonlyMap<string, number>) => edit("skew", (l) => setSkews(l, angles));

  /** Sets a form field of document `docId` as one undoable step. */
  const fillField = (docId: DocId, name: string, value: string) =>
    edit("form", (l) => setFieldValue(l, docId, name, value));

  /** Sets recognized text per page key as one undoable step. */
  const ocrPages = (found: ReadonlyMap<string, readonly OcrLine[]>) => edit("ocr", (l) => setOcr(l, found));

  /** Changes the marks of one page as one undoable step. */
  const markPage = (key: string, change: (marks: readonly Mark[]) => readonly Mark[]) =>
    edit("mark", (l) => editMarks(l, key, change));

  /** Table of contents and page tag changes, each one undoable step. */
  const outline = {
    add: (key: string, title: string, level?: number) => edit("outline", (l) => addBookmark(l, key, title, level)),
    update: (id: string, change: { title?: string; level?: number }) => edit("outline", (l) => updateBookmark(l, id, change)),
    remove: (id: string) => edit("outline", (l) => removeBookmark(l, id)),
  };
  const tagPages = (targets: ReadonlySet<string>, tag: PageTag) => edit("tag", (l) => toggleTag(l, targets, tag));

  const step = useCallback(async (fn: (h: History) => Promise<History>) => {
    const next = await fn(historyRef.current);
    historyRef.current = next;
    setHistory(next);
  }, []);

  return {
    engine,
    thumbs,
    sources,
    pages,
    order,
    selection,
    addFiles,
    rotate,
    rotateKeys,
    /** Any pure page-list change as one undoable step (used by the wizard). */
    editPages: edit,
    remove,
    duplicate,
    move,
    moveTo,
    cropPages,
    uncropPages,
    setCropMap,
    skewPages,
    /** There are changes that are in no file yet. */
    unsaved,
    /** The same, also counting edits made since the last render. */
    hasUnsaved: () => isUnsaved(pagesRef.current, savedRef.current.pages) || unsaved,
    /** Call once `list` is in a file: what was edited since then stays unsaved. */
    markSaved: (list: readonly PageRef[]) => setSaved({ pages: list, protection }),
    resaveImages,
    setResaveImages,
    flattenMarks,
    setFlattenMarks,
    markPage,
    outline,
    tagPages,
    ocrPages,
    fillField,
    protection,
    setProtection,
    assets,
    addAsset,
    click: (key: string, mods: ClickMods) => setSelection((s) => clickSelect(s, order, key, mods)),
    selectAll: () => setSelection(selectAll(order)),
    /** Selects these pages, dropping any that are gone. */
    select: (picked: Iterable<string>) => setSelection(() => boxSelect(emptySelection, [...picked])),
    setSelection,
    clearSelection: () => setSelection(emptySelection),
    undo: () => step(undo),
    redo: () => step(redo),
    canUndo: canUndo(history),
    canRedo: canRedo(history),
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
