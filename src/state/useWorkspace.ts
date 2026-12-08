// The workspace: open source files, the page list built from them, the
// selection, and undo history. Page edits are undoable; file I/O lives in
// useFileActions.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { canRedo, canUndo, emptyHistory, execute, redo, undo, type History } from "../commands/history";
import { PdfEngine } from "../engine/client";
import type { DocId } from "../engine/protocol";
import { ThumbnailStore } from "../engine/thumbnails";
import {
  appendPages,
  deletePages,
  duplicatePages,
  movePages,
  pagesFromDoc,
  rotatePages,
  type PageRef,
} from "../model/pages";
import { applyFrame, clearCrop, type CropRect } from "../model/crop";
import { setSkews } from "../model/skew";
import { setCrops } from "../model/wizard";
import {
  clickSelect,
  emptySelection,
  pruneSelection,
  selectAll,
  type ClickMods,
  type Selection,
} from "../model/selection";
import { readOpened, type OpenedFile } from "../platform/files";

const RENDER_CONCURRENCY = 2;
// ~2 thumbnails per page of a 300-page document; each is a small PNG.
const MAX_CACHED_THUMBS = 600;

export type Source = { file: OpenedFile; docId: DocId };

export type EditLabel = "add" | "rotate" | "delete" | "duplicate" | "move" | "crop" | "skew";

export function useWorkspace() {
  const engineRef = useRef<PdfEngine | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [pages, setPages] = useState<PageRef[]>([]);
  const [selection, setSelection] = useState<Selection>(emptySelection);
  const [history, setHistory] = useState<History>(emptyHistory);
  // Save option (not an edit): deskewed scans get a new straight image.
  const [resaveImages, setResaveImages] = useState(false);
  // Refs let async commands read the latest values without stale closures.
  const pagesRef = useRef(pages);
  const historyRef = useRef(history);
  pagesRef.current = pages;
  historyRef.current = history;

  const engine = useCallback((): PdfEngine => {
    if (!engineRef.current) throw new Error("PDF engine is not ready");
    return engineRef.current;
  }, []);

  const thumbs = useMemo(
    () => new ThumbnailStore(engine, { concurrency: RENDER_CONCURRENCY, maxCached: MAX_CACHED_THUMBS }),
    [engine],
  );

  useEffect(() => {
    const created = PdfEngine.create();
    engineRef.current = created;
    return () => {
      thumbs.clear(); // cached images belong to this engine's doc ids
      created.terminate();
    };
  }, [thumbs]);

  const order = useMemo(() => pages.map((p) => p.key), [pages]);

  useEffect(() => {
    setSelection((s) => pruneSelection(s, order));
  }, [order]);

  /** Applies a pure page-list change as one undoable step. */
  const edit = useCallback(async (label: EditLabel, change: (list: PageRef[]) => PageRef[]) => {
    const before = pagesRef.current;
    const after = change(before);
    if (after.length === before.length && after.every((p, i) => p === before[i])) return;
    const next = await execute(historyRef.current, {
      label,
      apply: async () => setPages(after),
      revert: async () => setPages(before),
    });
    historyRef.current = next;
    setHistory(next);
  }, []);

  /**
   * Reads and opens files, then appends their pages (merge). Opening into an
   * empty workspace starts a new document: it is not an undoable step, so
   * Undo never makes the document disappear.
   */
  const addFiles = useCallback(
    async (files: OpenedFile[]) => {
      const opened: Source[] = [];
      const added: PageRef[] = [];
      for (const file of files) {
        const bytes = await readOpened(file.id);
        const res = await engine().call("open", { bytes }, [bytes.buffer as ArrayBuffer]);
        opened.push({ file, docId: res.docId });
        added.push(...pagesFromDoc(res.docId, res.pages));
      }
      setSources((s) => [...s, ...opened]);
      if (pagesRef.current.length > 0) {
        await edit("add", (list) => appendPages(list, added));
        return;
      }
      pagesRef.current = added;
      setPages(added);
      historyRef.current = emptyHistory;
      setHistory(emptyHistory);
    },
    [edit, engine],
  );

  const keys = selection.keys;
  const rotate = (delta: 90 | -90) => edit("rotate", (l) => rotatePages(l, keys, delta));
  /** Turns the pages in `targets` by a quarter turn (the paper turns with them). */
  const rotateKeys = (targets: ReadonlySet<string>, delta: 90 | -90) => edit("rotate", (l) => rotatePages(l, targets, delta));
  const remove = () => edit("delete", (l) => deletePages(l, keys));
  const duplicate = () => edit("duplicate", (l) => duplicatePages(l, keys));
  const move = (moving: ReadonlySet<string>, beforeKey: string | null) =>
    edit("move", (l) => movePages(l, moving, beforeKey));

  /** Applies a crop frame (display space, drawn on `currentKey`) to `targets`. */
  const cropPages = (targets: ReadonlySet<string>, currentKey: string, frame: CropRect, mirror: boolean) =>
    edit("crop", (l) => applyFrame(l, targets, currentKey, frame, mirror));
  const uncropPages = (targets: ReadonlySet<string>) => edit("crop", (l) => clearCrop(l, targets));
  /** Sets each page's crop (unrotated page space; undefined removes it) as one undoable step. */
  const setCropMap = (crops: ReadonlyMap<string, CropRect | undefined>) => edit("crop", (l) => setCrops(l, crops));
  /** Sets deskew angles (degrees, clockwise) per page key, as one undoable step. */
  const skewPages = (angles: ReadonlyMap<string, number>) => edit("skew", (l) => setSkews(l, angles));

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
    cropPages,
    uncropPages,
    setCropMap,
    skewPages,
    resaveImages,
    setResaveImages,
    click: (key: string, mods: ClickMods) => setSelection((s) => clickSelect(s, order, key, mods)),
    selectAll: () => setSelection(selectAll(order)),
    clearSelection: () => setSelection(emptySelection),
    undo: () => step(undo),
    redo: () => step(redo),
    canUndo: canUndo(history),
    canRedo: canRedo(history),
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
