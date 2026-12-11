// Everything one open document needs: its workspace (pages, undo), file
// actions, text recognition, view settings, dragging pages out, and which
// full-screen tool or dialog is open. A window holds one, or two side by
// side in split view (M11-5).
import { useState } from "react";
import { confirmDialog } from "../platform/files";
import { useDragOut } from "../components/useDragOut";
import type { Messages } from "../i18n/messages";
import type { AskPassword } from "./open-file";
import { useFileActions } from "./useFileActions";
import { useOcr } from "./useOcr";
import { useView } from "./useView";
import { useWorkspace, type Workspace } from "./useWorkspace";

/** Full-screen tools that replace the page view. */
export type Screen = { kind: "pages" } | { kind: "crop"; key: string } | { kind: "annotate"; key: string } | { kind: "wizard" };
export type DialogName = "split" | "protect" | "pictures" | null;

/** The page a tool opens on: the last clicked selected page, else the one in view. */
export function startKey(ws: Workspace, inView: string | null): string | null {
  const { anchor, keys } = ws.selection;
  if (anchor && keys.has(anchor)) return anchor;
  return ws.pages.find((p) => keys.has(p.key))?.key ?? inView ?? ws.pages[0]?.key ?? null;
}

export function useDocument(t: Messages, askPassword: AskPassword) {
  const ws = useWorkspace(askPassword);
  const io = useFileActions(ws, t);
  const ocr = useOcr(ws, t);
  const views = useView(ws);
  const dragOut = useDragOut(ws, io.composeQuiet, io.reportError);
  const [screen, setScreen] = useState<Screen>({ kind: "pages" });
  const [dialog, setDialog] = useState<DialogName>(null);

  const hasPages = ws.pages.length > 0;
  // A tool whose page went away (undo, delete) falls back to the page view.
  const shown: Screen = screen.kind === "wizard" || (hasPages && screen.kind !== "pages") ? screen : { kind: "pages" };

  /** A full-screen tool replaces the properties panel, so options shown there are dropped. */
  const show = (next: Screen) => {
    setDialog(null);
    setScreen(next);
  };
  const openTool = (kind: "crop" | "annotate") => {
    const key = startKey(ws, views.currentKey);
    if (key) show({ kind, key });
  };

  return {
    ws,
    io,
    ocr,
    views,
    dragOut,
    screen: shown,
    closeScreen: () => setScreen({ kind: "pages" }),
    crop: () => openTool("crop"),
    annotate: () => openTool("annotate"),
    wizard: () => show({ kind: "wizard" }),
    dialog,
    setDialog,
    /** Asks first, then writes over the first opened file. */
    confirmOverwrite: async () => {
      const name = io.workingName;
      if (!name) return;
      // A picture opened as a page is never written over with a PDF: save a new file instead.
      if (!/\.pdf$/i.test(name)) return io.saveAs();
      if (!(await confirmDialog(t.confirmOverwrite(name), t.confirmOverwriteTitle))) return;
      await io.overwrite();
    },
    busy: io.status.kind === "busy",
    /** A full-screen tool is open, so page commands are off. */
    inTool: shown.kind !== "pages",
  };
}

export type Doc = ReturnType<typeof useDocument>;
