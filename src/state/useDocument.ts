// Holds the open document: which file it came from, its pages, and history.
import { useCallback, useEffect, useRef, useState } from "react";
import { canRedo, canUndo, emptyHistory, redo, undo, type History } from "../commands/history";
import { PdfEngine } from "../engine/client";
import type { PageInfo } from "../engine/pdf-ops";
import type { DocId } from "../engine/protocol";
import {
  openPdfDialog,
  overwriteTarget,
  pickSaveTarget,
  readOpened,
  writePdf,
  type OpenedFile,
  type SaveTarget,
} from "../platform/files";

export type OpenDoc = { file: OpenedFile; docId: DocId; pages: PageInfo[] };

export type Status =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "saved"; path: string }
  | { kind: "error"; action: "open" | "save"; message: string };

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function useDocument() {
  const engineRef = useRef<PdfEngine | null>(null);
  const [doc, setDoc] = useState<OpenDoc | null>(null);
  const [history, setHistory] = useState<History>(emptyHistory);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  useEffect(() => {
    const engine = PdfEngine.create();
    engineRef.current = engine;
    return () => engine.terminate();
  }, []);

  const engine = useCallback((): PdfEngine => {
    if (!engineRef.current) throw new Error("PDF engine is not ready");
    return engineRef.current;
  }, []);

  const open = useCallback(async () => {
    try {
      const [file] = await openPdfDialog();
      if (!file) return;
      setStatus({ kind: "busy" });
      const bytes = await readOpened(file.id);
      const { docId, pages } = await engine().call("open", { bytes }, [bytes.buffer as ArrayBuffer]);
      if (doc) await engine().call("close", { docId: doc.docId });
      setDoc({ file, docId, pages });
      setHistory(emptyHistory);
      setStatus({ kind: "idle" });
    } catch (err) {
      setStatus({ kind: "error", action: "open", message: messageOf(err) });
    }
  }, [doc, engine]);

  const saveTo = useCallback(
    async (getTarget: (sourceId: number) => Promise<SaveTarget | null>) => {
      if (!doc) return;
      try {
        const target = await getTarget(doc.file.id);
        if (!target) return;
        setStatus({ kind: "busy" });
        const { bytes } = await engine().call("save", { docId: doc.docId });
        await writePdf(target, bytes);
        setStatus({ kind: "saved", path: target.path });
      } catch (err) {
        setStatus({ kind: "error", action: "save", message: messageOf(err) });
      }
    },
    [doc, engine],
  );

  const saveAsNew = useCallback(() => saveTo(pickSaveTarget), [saveTo]);
  const overwrite = useCallback(() => saveTo(overwriteTarget), [saveTo]);
  const doUndo = useCallback(async () => setHistory(await undo(history)), [history]);
  const doRedo = useCallback(async () => setHistory(await redo(history)), [history]);

  return {
    doc,
    status,
    engine,
    open,
    saveAsNew,
    overwrite,
    undo: doUndo,
    redo: doRedo,
    canUndo: canUndo(history),
    canRedo: canRedo(history),
  };
}
