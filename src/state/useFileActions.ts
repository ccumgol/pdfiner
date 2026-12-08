// Opening, saving, exporting and splitting. Turns workspace pages into
// output PDFs via the engine and writes them through the Rust side.
import { useCallback, useState } from "react";
import type { ComposeRef } from "../engine/protocol";
import type { PageRef } from "../model/pages";
import type { RangeGroup } from "../model/ranges";
import {
  openPdfDialog,
  overwriteTarget,
  pickOutputFolder,
  pickSaveTarget,
  writePdf,
  writePdfInFolder,
  type OpenedFile,
  type SaveTarget,
} from "../platform/files";
import type { Workspace } from "./useWorkspace";

export type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "saved"; path: string }
  | { kind: "savedMany"; count: number; folder: string }
  | { kind: "error"; action: "open" | "save"; message: string };

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

const toRef = (p: PageRef): ComposeRef => ({
  docId: p.docId,
  srcIndex: p.srcIndex,
  rotation: p.rotation,
  crop: p.crop,
  skew: p.skew,
});

/** "주보.pdf" -> "주보" */
export const stemOf = (name: string) => name.replace(/\.pdf$/i, "") || "document";

export function useFileActions(ws: Workspace) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const first = ws.sources[0];

  const run = useCallback(async (action: "open" | "save", body: () => Promise<Status | null>) => {
    try {
      setStatus({ kind: "busy" });
      setStatus((await body()) ?? { kind: "idle" });
    } catch (err) {
      setStatus({ kind: "error", action, message: messageOf(err) });
    }
  }, []);

  const add = useCallback(
    (files: OpenedFile[]) =>
      run("open", async () => {
        if (files.length > 0) await ws.addFiles(files);
        return null;
      }),
    [run, ws],
  );

  const openDialog = useCallback(async () => {
    try {
      await add(await openPdfDialog());
    } catch (err) {
      setStatus({ kind: "error", action: "open", message: messageOf(err) });
    }
  }, [add]);

  const writeOne = useCallback(
    (pages: PageRef[], getTarget: (sourceId: number) => Promise<SaveTarget | null>) =>
      run("save", async () => {
        if (!first || pages.length === 0) return null;
        const target = await getTarget(first.file.id);
        if (!target) return null;
        const { files } = await ws.engine().call("compose", { groups: [pages.map(toRef)], resaveImages: ws.resaveImages });
        await writePdf(target, files[0]);
        return { kind: "saved", path: target.path };
      }),
    [first, run, ws],
  );

  /** Writes each group of page positions as its own file in a chosen folder. */
  const split = useCallback(
    (groups: RangeGroup[]) =>
      run("save", async () => {
        if (!first || groups.length === 0) return null;
        const folder = await pickOutputFolder(first.file.id);
        if (!folder) return null;
        const refs = groups.map((g) => g.indices.map((i) => toRef(ws.pages[i])));
        const { files } = await ws.engine().call("compose", { groups: refs, resaveImages: ws.resaveImages });
        const stem = stemOf(first.file.name);
        for (const [i, bytes] of files.entries()) {
          await writePdfInFolder(folder, `${stem}_${groups[i].label}.pdf`, bytes);
        }
        return { kind: "savedMany", count: files.length, folder: folder.path };
      }),
    [first, run, ws],
  );

  const selectedPages = ws.pages.filter((p) => ws.selection.keys.has(p.key));

  return {
    status,
    openDialog,
    add,
    saveAsNew: () => writeOne(ws.pages, pickSaveTarget),
    overwrite: () => writeOne(ws.pages, overwriteTarget),
    exportSelection: () => writeOne(selectedPages, pickSaveTarget),
    split,
  };
}
