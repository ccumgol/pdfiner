// Everything one open document needs: its workspace (pages, undo), file
// actions, text recognition, view settings, dragging pages out, and which
// full-screen tool or dialog is open. A window holds one, or two side by
// side in split view (M11-5).
import { useCallback, useRef, useState } from "react";
import { groupsIn } from "../model/annots-shown";
import { confirmDialog } from "../platform/files";
import { isAndroidApp } from "../platform/os";
import { useDragOut } from "../components/useDragOut";
import type { Messages } from "../i18n/messages";
import { finishThen, type FinishTool } from "./leave-tool";
import type { AskPassword } from "./open-file";
import { useFileActions } from "./useFileActions";
import { useFind } from "./useFind";
import { useOcr } from "./useOcr";
import { usePageClipboard } from "./usePageClipboard";
import { useView } from "./useView";
import { useWorkspace, type Workspace } from "./useWorkspace";

/** Full-screen tools that replace the page view. */
export type Screen = { kind: "pages" } | { kind: "crop"; key: string } | { kind: "annotate"; key: string } | { kind: "wizard" };
export type DialogName = "split" | "protect" | "pictures" | "print" | "final" | null;
/** The modes of the top bar's mode tabs: the page view or one of the tools. */
export type Mode = Screen["kind"];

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
  const find = useFind(ws, views, io.reportError);
  const dragOut = useDragOut(ws, io.composeQuiet, io.reportError);
  const [screen, setScreen] = useState<Screen>({ kind: "pages" });
  const clipboard = usePageClipboard(ws, io);
  const [dialog, showDialog] = useState<DialogName>(null);
  /** The picture export was opened for the selected pages, not for the document. */
  const [picturesOfSelected, setPicturesOfSelected] = useState(false);
  const setDialog = useCallback((name: DialogName) => {
    setPicturesOfSelected(false);
    showDialog(name);
  }, []);
  /** The pages the print question is about (null: all). */
  const [printKeys, setPrintKeys] = useState<ReadonlySet<string> | null>(null);
  // The open tool registers how it finishes, so switching modes keeps its pending edit.
  const finishTool = useRef<FinishTool | undefined>(undefined);
  const setFinishTool = useCallback((finish: FinishTool | undefined) => {
    finishTool.current = finish;
  }, []);
  const leaveThen = (next: () => void) => void finishThen(finishTool.current, next, io.reportError);

  const hasPages = ws.pages.length > 0;
  /** Asks before printing only when there is something to leave out. */
  const printPages = (keys: ReadonlySet<string> | null) => {
    const pages = keys ? ws.pages.filter((p) => keys.has(p.key)) : ws.pages;
    const found = groupsIn(pages);
    setPrintKeys(keys);
    if (found.annots || found.signed) setDialog("print");
    else void io.print(undefined, pages);
  };
  // A tool whose page went away (undo, delete) falls back to the page view.
  const shown: Screen = screen.kind === "wizard" || (hasPages && screen.kind !== "pages") ? screen : { kind: "pages" };

  /** A full-screen tool replaces the properties panel, so options shown there are dropped. */
  const show = (next: Screen) => {
    setDialog(null);
    setScreen(next);
  };
  const openTool = (kind: "crop" | "annotate") => {
    const key = startKey(ws, views.currentKey);
    if (!key) return;
    // New annotations must not vanish on the way back to the pages.
    if (kind === "annotate") views.showAll();
    views.toolZoom.reset();
    show({ kind, key });
  };

  /** What the zoom commands act on: the page view or the open tool; null where nothing zooms. */
  const pageZoom = views.view.sidebar && hasPages ? { level: views.view.zoom, step: views.zoom } : null;
  const toolZoom = shown.kind === "crop" || shown.kind === "annotate" ? views.toolZoom : null;

  return {
    ws,
    io,
    zoom: shown.kind === "pages" ? pageZoom : toolZoom,
    /** A tool is open that may hold an edit not in the page list yet. */
    editing: shown.kind === "crop" || shown.kind === "annotate",
    /** What closing the window needs (see may-close.ts). */
    closing: {
      settle: async () => {
        // A field or text box takes what was typed when it loses focus.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        await new Promise((done) => setTimeout(done));
        await finishTool.current?.();
      },
      hasUnsaved: ws.hasUnsaved,
      save: io.saveToClose,
    },
    ocr,
    views,
    find,
    dragOut,
    screen: shown,
    closeScreen: () => setScreen({ kind: "pages" }),
    crop: () => leaveThen(() => openTool("crop")),
    annotate: () => leaveThen(() => openTool("annotate")),
    wizard: () => leaveThen(() => show({ kind: "wizard" })),
    /** Opens a mode from the mode tabs; the open tool finishes first. */
    setMode: (mode: Mode) => {
      if (mode === shown.kind) return;
      if (mode === "crop" || mode === "annotate") leaveThen(() => openTool(mode));
      else if (mode === "wizard") leaveThen(() => show({ kind: "wizard" }));
      else leaveThen(() => setScreen({ kind: "pages" }));
    },
    setFinishTool,
    dialog,
    setDialog,
    picturesOfSelected,
    askSelectedPictures: () => {
      showDialog("pictures");
      setPicturesOfSelected(true);
    },
    /** Asks first, then writes over the first opened file. */
    confirmOverwrite: async () => {
      const name = io.workingName;
      if (!name) return;
      // A picture opened as a page is never written over with a PDF: save a new file instead.
      if (!/\.pdf$/i.test(name)) return io.saveAs();
      if (!(await confirmDialog(t.confirmOverwrite(name), t.confirmOverwriteTitle, { yes: t.yes, no: t.no }))) return;
      await io.overwrite();
    },
    print: () => printPages(null),
    /** Absent where printing does not work (Android WebView). */
    printSelection: isAndroidApp ? undefined : () => printPages(ws.selection.keys),
    /** What the print question is about. */
    toPrint: printKeys ? ws.pages.filter((p) => printKeys.has(p.key)) : ws.pages,
    clipboard,
    busy: io.status.kind === "busy",
    /** A full-screen tool is open, so page commands are off. */
    inTool: shown.kind !== "pages",
  };
}

export type Doc = ReturnType<typeof useDocument>;
