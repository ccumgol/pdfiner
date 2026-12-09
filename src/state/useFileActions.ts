// Opening, saving, exporting and splitting. Turns workspace pages into
// output PDFs via the engine and writes them through the Rust side.
import { useCallback, useState } from "react";
import type { ComposeRef } from "../engine/protocol";
import { hasWhiteout, usedAssets } from "../model/marks";
import { savePassword } from "../model/protection";
import type { PageRef } from "../model/pages";
import type { Messages } from "../i18n/messages";
import type { RangeGroup } from "../model/ranges";
import {
  confirmDialog,
  openPdfDialog,
  overwriteTarget,
  pickOutputFolder,
  pickSaveTarget,
  writePdf,
  writePdfInFolder,
  type OpenedFile,
  type SaveTarget,
} from "../platform/files";
import { fontsFor } from "../platform/fonts";
import { hasWindows, newWindow } from "../platform/windows";
import type { Workspace } from "./useWorkspace";

export type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "saved"; path: string }
  | { kind: "savedMany"; count: number; folder: string }
  | { kind: "error"; action: "open" | "save"; message: string }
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
});

/** Bytes of the pictures the pages' marks use, by asset id. */
export function assetsFor(ws: Workspace, pages: readonly PageRef[]): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  for (const id of usedAssets(pages)) {
    const asset = ws.assets.get(id);
    if (asset) out[id] = asset.bytes;
  }
  return out;
}

/** "주보.pdf" -> "주보" */
export const stemOf = (name: string) => name.replace(/\.pdf$/i, "") || "document";

export function useFileActions(ws: Workspace, t: Messages) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const first = ws.sources[0];

  /**
   * Builds one PDF per group. A whiteout only covers what is under it, so
   * unless marks are baked anyway, saving one asks whether to bake.
   */
  const compose = useCallback(
    async (groups: readonly PageRef[][], quiet = false, password?: string) => {
      const all = groups.flat();
      // Without asking (dragging pages out), whiteouts are baked to be safe.
      const bake = () => quiet || confirmDialog(t.whiteoutWarning, t.whiteoutWarningTitle);
      const flatten = ws.flattenMarks || (hasWhiteout(all) && (await bake()));
      const { files } = await ws.engine().call("compose", {
        groups: groups.map((g) => g.map(toRef)),
        resaveImages: ws.resaveImages,
        assets: { ...assetsFor(ws, all), ...(await fontsFor(all)) },
        password: password ?? savePassword(ws.protection, ws.sources),
        flatten,
      });
      return files;
    },
    [t, ws],
  );

  const run = useCallback(async (action: "open" | "save", body: () => Promise<Status | null>) => {
    try {
      setStatus({ kind: "busy" });
      setStatus((await body()) ?? { kind: "idle" });
    } catch (err) {
      setStatus({ kind: "error", action, message: messageOf(err) });
    }
  }, []);

  const add = useCallback(
    (files: OpenedFile[], beforeKey: string | null = null) =>
      run("open", async () => {
        if (files.length === 0) return null;
        const { xfa, skipped } = await ws.addFiles(files, beforeKey);
        const notes = [
          ...(xfa.length > 0 ? [t.xfaNotice(xfa.join(", "))] : []),
          ...(skipped.length > 0 ? [t.skippedProtected(skipped.join(", "))] : []),
        ];
        return notes.length > 0 ? { kind: "notice", message: notes.join(" ") } : null;
      }),
    [run, t, ws],
  );

  const openDialog = useCallback(async () => {
    try {
      await add(await openPdfDialog());
    } catch (err) {
      setStatus({ kind: "error", action: "open", message: messageOf(err) });
    }
  }, [add]);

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
    async (pages: readonly PageRef[]) => (await compose([[...pages]], true))[0],
    [compose],
  );

  const writeOne = useCallback(
    (pages: PageRef[], getTarget: (sourceId: number) => Promise<SaveTarget | null>) =>
      run("save", async () => {
        if (!first || pages.length === 0) return null;
        const target = await getTarget(first.file.id);
        if (!target) return null;
        const files = await compose([pages]);
        await writePdf(target, files[0]);
        return { kind: "saved", path: target.path };
      }),
    [compose, first, run],
  );

  /**
   * Writes `pages` to a target already approved by the user (AI assistant
   * saves). Unlike the toolbar actions, failures are thrown to the caller.
   */
  const saveTo = useCallback(
    async (pages: readonly PageRef[], target: SaveTarget, password?: string) => {
      setStatus({ kind: "busy" });
      try {
        const files = await compose([[...pages]], false, password);
        await writePdf(target, files[0]);
        setStatus({ kind: "saved", path: target.path });
      } catch (err) {
        setStatus({ kind: "error", action: "save", message: messageOf(err) });
        throw err;
      }
    },
    [compose],
  );

  /** Writes each group of page positions as its own file in a chosen folder. */
  const split = useCallback(
    (groups: RangeGroup[]) =>
      run("save", async () => {
        if (!first || groups.length === 0) return null;
        const folder = await pickOutputFolder(first.file.id);
        if (!folder) return null;
        const files = await compose(groups.map((g) => g.indices.map((i) => ws.pages[i])));
        const stem = stemOf(first.file.name);
        for (const [i, bytes] of files.entries()) {
          await writePdfInFolder(folder, `${stem}_${groups[i].label}.pdf`, bytes);
        }
        return { kind: "savedMany", count: files.length, folder: folder.path };
      }),
    [compose, first, run, ws.pages],
  );

  const selectedPages = ws.pages.filter((p) => ws.selection.keys.has(p.key));

  return {
    status,
    openDialog,
    /** Absent where there is only one window (browser). */
    openInNewWindow: hasWindows ? openInNewWindow : undefined,
    composeQuiet,
    reportError,
    add,
    saveAsNew: () => writeOne(ws.pages, pickSaveTarget),
    overwrite: () => writeOne(ws.pages, overwriteTarget),
    exportSelection: () => writeOne(selectedPages, pickSaveTarget),
    split,
    saveTo,
  };
}
