// Opening, saving, exporting and splitting. Turns workspace pages into
// output PDFs via the engine and writes them through the Rust side.
import { insertBefore } from "../model/selection";
import { useCallback, useState } from "react";
import type { ComposeRef } from "../engine/protocol";
import { ALL_SHOWN, type Shown } from "../model/annots-shown";
import { hasWhiteout, usedAssets } from "../model/marks";
import { savePassword } from "../model/protection";
import { deletePages, type PageRef } from "../model/pages";
import { samePages } from "../model/unsaved";
import type { Messages } from "../i18n/messages";
import type { RangeGroup } from "../model/ranges";
import { pictureFileNames, type PictureOptions } from "../model/picture-export";
import {
  confirmDialog,
  openPdfDialog,
  canKeepSaved,
  canShare,
  chooseDialog,
  keepPdf,
  keepSaved,
  overwriteTarget,
  pickOutputFolder,
  pickSaveTarget,
  sharePdf,
  writePdf,
  writePdfInFolder,
  writePictureInFolder,
  type OpenedFile,
  type SaveTarget,
} from "../platform/files";
import { fontsFor } from "../platform/fonts";
import { printPictures } from "../platform/print";
import { pagesFileName, pdfFileName } from "../model/page-file-name";
import { printDpi } from "../model/print";
import { noteRecent } from "../platform/recent";
import { hasWindows, newWindow } from "../platform/windows";
import type { Workspace } from "./useWorkspace";

export type Status =
  | { kind: "idle" }
  | { kind: "busy"; printing?: boolean }
  | { kind: "saved"; path: string }
  | { kind: "savedMany"; count: number; folder: string }
  | { kind: "error"; action: "open" | "save" | "print"; message: string }
  /** Something the user should know that is not an error (e.g. an XFA form). */
  | { kind: "notice"; message: string };

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

export const toRef = (p: PageRef): ComposeRef => ({
  docId: p.docId,
  srcIndex: p.srcIndex,
  rotation: p.rotation,
  crop: p.crop,
  skew: p.skew,
  marks: p.marks,
  fields: p.fields,
  ocr: p.ocr,
  bookmarks: p.bookmarks?.map(({ title, level }) => ({ title, level })),
  tags: p.tags,
});

type ComposeChoices = {
  /** Ask nothing. */
  quiet?: boolean;
  password?: string;
  /** Which annotations go in (all when absent). */
  shown?: Shown;
  /** A copy to send out, which cannot be changed. */
  final?: boolean;
};

/** The last part of a path, on either platform. */
const fileNameOf = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** Bytes of the pictures the pages' marks use, by asset id. */
export function assetsFor(ws: Workspace, pages: readonly PageRef[]): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  for (const id of usedAssets(pages)) {
    const asset = ws.assets.get(id);
    if (asset) out[id] = asset.bytes;
  }
  return out;
}

/** "주보.pdf" -> "주보" (also for a picture opened as a page: "photo.jpg" -> "photo") */
export const stemOf = (name: string) => name.replace(/\.(pdf|png|jpe?g|gif|bmp|tiff?|webp|heic|heif|avif)$/i, "") || "document";

type WriteChoices = ComposeChoices & { after?: (target: SaveTarget) => Promise<void> };
/** Suggests a name that tells the copy from the file being edited. */
const pickFinalTarget = (sourceId: number) => pickSaveTarget(sourceId, true);

export function useFileActions(ws: Workspace, t: Messages) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  /** The file this window edits and overwrites: the first opened one, until Save As moves on to a new file. */
  const [working, setWorking] = useState<OpenedFile | null>(null);
  const first = ws.sources[0];
  const workingFile = working ?? first?.file ?? null;

  /**
   * Builds one PDF per group. A whiteout only covers what is under it, so
   * unless marks are baked anyway, saving one asks whether to bake.
   */
  const compose = useCallback(
    async (groups: readonly PageRef[][], { quiet = false, password, shown, final }: ComposeChoices = {}) => {
      const all = groups.flat();
      // Without asking (dragging pages out), whiteouts are baked to be safe.
      const bake = () => quiet || confirmDialog(t.whiteoutWarning, t.whiteoutWarningTitle, { yes: t.yes, no: t.no });
      const flatten = ws.flattenMarks || final || (hasWhiteout(all) && (await bake()));
      const { files } = await ws.engine().call("compose", {
        groups: groups.map((g) => g.map(toRef)),
        resaveImages: ws.resaveImages,
        assets: { ...assetsFor(ws, all), ...(await fontsFor(all)) },
        password: password ?? savePassword(ws.protection, ws.sources),
        flatten,
        shown,
        final,
      });
      return files;
    },
    [t, ws],
  );

  const run = useCallback(async (action: "open" | "save" | "print", body: () => Promise<Status | null>): Promise<Status> => {
    const end = (status: Status) => {
      setStatus(status);
      return status;
    };
    try {
      setStatus({ kind: "busy", printing: action === "print" });
      return end((await body()) ?? { kind: "idle" });
    } catch (err) {
      return end({ kind: "error", action, message: messageOf(err) });
    }
  }, []);

  const add = useCallback(
    async (files: OpenedFile[], beforeKey: string | null = null, options: { unsaved?: boolean } = {}): Promise<void> => {
      await run("open", async () => {
        if (files.length === 0) return null;
        const { xfa, skipped } = await ws.addFiles(files, beforeKey, options);
        // Only the menu's list: opening must not fail over it.
        noteRecent(files.filter((f) => !skipped.includes(f.name))).catch((err: unknown) => console.warn("could not note the recent files", err));
        const notes = [
          ...(xfa.length > 0 ? [t.xfaNotice(xfa.join(", "))] : []),
          ...(skipped.length > 0 ? [t.skippedProtected(skipped.join(", "))] : []),
        ];
        return notes.length > 0 ? { kind: "notice", message: notes.join(" ") } : null;
      });
    },
    [run, t, ws],
  );

  const openDialog = useCallback(async () => {
    try {
      await add(await openPdfDialog());
    } catch (err) {
      setStatus({ kind: "error", action: "open", message: messageOf(err) });
    }
  }, [add]);

  /** Inserts chosen PDFs after the last selected page (at the end when none is). */
  const insertDialog = useCallback(async () => {
    try {
      await add(await openPdfDialog(), insertBefore(ws.selection, ws.order));
    } catch (err) {
      setStatus({ kind: "error", action: "open", message: messageOf(err) });
    }
  }, [add, ws.selection, ws.order]);

  /** Shows an error from window and drag actions in the status line. */
  const reportError = useCallback((err: unknown) => {
    setStatus({ kind: "error", action: "open", message: messageOf(err) });
  }, []);

  /** Opens chosen files in a new window (this one already has a document). */
  const openInNewWindow = useCallback(async () => {
    try {
      const files = await openPdfDialog();
      if (files.length > 0) await newWindow(files.map((f) => f.id));
    } catch (err) {
      setStatus({ kind: "error", action: "open", message: messageOf(err) });
    }
  }, []);

  /** One PDF of `pages` without any question (for dragging pages out). */
  const composeQuiet = useCallback(
    async (pages: readonly PageRef[]) => (await compose([[...pages]], { quiet: true }))[0],
    [compose],
  );

  /** Writes `pages` to the target `getTarget` gives; `after` runs once the file is written. */
  const writeOne = useCallback(
    (pages: PageRef[], getTarget: (sourceId: number) => Promise<SaveTarget | null>, { after, ...choices }: WriteChoices = {}) =>
      run("save", async () => {
        if (!workingFile || pages.length === 0) return null;
        const target = await getTarget(workingFile.id);
        if (!target) return null;
        const files = await compose([pages], choices);
        await writePdf(target, files[0]);
        await after?.(target);
        return { kind: "saved", path: target.path };
      }),
    [compose, workingFile, run],
  );

  /** Writes the whole document: its changes are then saved. True when it was written. */
  const writeAll = async (getTarget: (sourceId: number) => Promise<SaveTarget | null>, after?: WriteChoices["after"]) => {
    const { pages } = ws;
    const { kind } = await writeOne(pages, getTarget, {
      after: async (target) => {
        ws.markSaved(pages);
        await after?.(target);
      },
    });
    return kind === "saved";
  };

  /** After Save As: asks which file this window goes on editing, and moves to the new one if chosen. */
  const chooseWorking = useCallback(
    async (target: SaveTarget) => {
      if (!canKeepSaved || !workingFile) return;
      const newName = fileNameOf(target.path);
      const toNew = await chooseDialog(t.saveAsContinue(newName, workingFile.name), t.saveAsContinueTitle, t.continueWithNew, t.continueWithOld);
      if (!toNew) return;
      const kept = await keepSaved(target);
      if (!kept) return;
      setWorking(kept);
      await noteRecent([kept]);
    },
    [t, workingFile],
  );

  /**
   * Writes `pages` to a target already approved by the user (AI assistant
   * saves). Unlike the toolbar actions, failures are thrown to the caller.
   */
  const saveTo = useCallback(
    async (pages: readonly PageRef[], target: SaveTarget, password?: string) => {
      setStatus({ kind: "busy" });
      try {
        const files = await compose([[...pages]], { password });
        await writePdf(target, files[0]);
        if (samePages(pages, ws.pages)) ws.markSaved(pages);
        setStatus({ kind: "saved", path: target.path });
      } catch (err) {
        setStatus({ kind: "error", action: "save", message: messageOf(err) });
        throw err;
      }
    },
    [compose, ws],
  );

  /** Writes each group of page positions as its own file in a chosen folder. */
  const split = useCallback(
    (groups: RangeGroup[]) =>
      run("save", async () => {
        if (!workingFile || groups.length === 0) return null;
        const folder = await pickOutputFolder(workingFile.id);
        if (!folder) return null;
        const files = await compose(groups.map((g) => g.indices.map((i) => ws.pages[i])));
        // Named after the file being edited (the new one after Save As).
        const stem = stemOf(workingFile.name);
        for (const [i, bytes] of files.entries()) {
          await writePdfInFolder(folder, `${stem}_${groups[i].label}.pdf`, bytes);
        }
        return { kind: "savedMany", count: files.length, folder: folder.path };
      }),
    [compose, workingFile, run, ws.pages],
  );

  /** Writes the pages at `indices` as one picture file each, with all edits, into a chosen folder. */
  const exportPictures = useCallback(
    (indices: readonly number[], options: Omit<PictureOptions, "scope">) =>
      run("save", async () => {
        if (!workingFile || indices.length === 0) return null;
        const folder = await pickOutputFolder(workingFile.id);
        if (!folder) return null;
        const [pdf] = await compose([indices.map((i) => ws.pages[i])]);
        const engine = ws.engine();
        // The composed copy is unencrypted only when no password is set; open it with the same one.
        const { docId } = await engine.call("open", { bytes: pdf, password: savePassword(ws.protection, ws.sources) });
        try {
          const { files } = await engine.call("pictures", {
            docId,
            indices: indices.map((_, i) => i),
            dpi: options.dpi,
            format: options.format,
          });
          const names = pictureFileNames(stemOf(workingFile.name), indices.map((i) => i + 1), ws.pages.length, options.format);
          for (const [i, bytes] of files.entries()) await writePictureInFolder(folder, names[i], bytes);
          return { kind: "savedMany", count: files.length, folder: folder.path };
        } finally {
          await engine.call("close", { docId });
        }
      }),
    [compose, workingFile, run, ws],
  );

  /** Prints pages (all unless said) with every edit, through the system print dialog; only the `shown` annotations. */
  const print = useCallback(
    (shown: Shown = ALL_SHOWN, pages: readonly PageRef[] = ws.pages) =>
      run("print", async () => {
        if (pages.length === 0) return null;
        const [pdf] = await compose([[...pages]], { quiet: true, shown });
        const engine = ws.engine();
        const { docId } = await engine.call("open", { bytes: pdf, password: savePassword(ws.protection, ws.sources) });
        let files: Uint8Array[];
        try {
          ({ files } = await engine.call("pictures", {
            docId,
            indices: pages.map((_, i) => i),
            dpi: printDpi(pages.length),
            format: "png",
          }));
        } finally {
          await engine.call("close", { docId });
        }
        await printPictures(files);
        return null;
      }),
    [compose, run, ws],
  );

  /** Hands the whole document with every edit to another app (Android share sheet). Not a save. */
  const share = useCallback(
    () =>
      run("save", async () => {
        if (!workingFile || ws.pages.length === 0) return null;
        const [pdf] = await compose([ws.pages]);
        await sharePdf(pdfFileName(workingFile.name), pdf);
        return null;
      }),
    [compose, run, workingFile, ws.pages],
  );

  const selectedPages = ws.pages.filter((p) => ws.selection.keys.has(p.key));
  const selectedNumbers = ws.pages.flatMap((p, i) => (ws.selection.keys.has(p.key) ? [i + 1] : []));

  /** Saves the selected pages as a file of their own, then takes them out of this document (Undo brings them back). */
  const extractSelection = () => {
    const taken = new Set(selectedPages.map((p) => p.key));
    /** Written over an open file, the pages taken out would be all that is left of it. */
    const pickOther = async (sourceId: number) => {
      const target = await pickSaveTarget(sourceId);
      const open = [...ws.sources.map((s) => s.file.path), workingFile?.path];
      if (target && open.includes(target.path)) throw new Error(t.pageExtractSame);
      return target;
    };
    return writeOne(selectedPages, pickOther, { after: () => ws.editPages("delete", (list) => deletePages(list, taken)) });
  };

  /** Each selected page as its own file, in a chosen folder. */
  const exportEach = () => split(selectedNumbers.map((n) => ({ label: String(n), indices: [n - 1] })));

  /** A copy of the selected pages in a window of their own. */
  const selectionInNewWindow = async () => {
    try {
      const bytes = await composeQuiet(selectedPages);
      const file = await keepPdf(bytes, pagesFileName(stemOf(workingFile?.name ?? ""), selectedNumbers));
      await newWindow([file.id]);
    } catch (err) {
      reportError(err);
    }
  };

  return {
    status,
    openDialog,
    insertDialog,
    /** Absent where there is only one window (browser). */
    openInNewWindow: hasWindows ? openInNewWindow : undefined,
    composeQuiet,
    reportError,
    add,
    saveAs: async () => void (await writeAll(pickSaveTarget, chooseWorking)),
    /** Save As for a window about to close: asks only where; false when it was not saved. */
    saveToClose: () => writeAll(pickSaveTarget),
    /** Saves a copy to send out: signatures fixed in the page, other apps may not change it. The window keeps its file. */
    saveFinal: (annots: boolean) => writeOne(ws.pages, pickFinalTarget, { shown: { annots, signed: true }, final: true }),
    /** The name of the file Overwrite writes to (null before anything is open). */
    workingName: workingFile?.name ?? null,
    /** Save As moved this window on to a file of its own. */
    movedOn: working !== null,
    overwrite: () => writeAll(overwriteTarget),
    exportSelection: () => writeOne(selectedPages, pickSaveTarget),
    extractSelection: () => void extractSelection(),
    exportEach: () => void exportEach(),
    /** Absent where there is only one window. */
    selectionInNewWindow: hasWindows ? () => void selectionInNewWindow() : undefined,
    split,
    exportPictures,
    print,
    /** Absent where there is no share sheet (desktop, browser). */
    share: canShare ? share : undefined,
    saveTo,
  };
}

export type FileActions = ReturnType<typeof useFileActions>;
