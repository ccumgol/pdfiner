// Cut, copy and paste of whole pages. The copied pages are kept inside the
// app window, so they can also go to the other document of split view. In
// the same document the pages are pasted as they are (still editable);
// into the other one they go as a PDF, like pages dragged there.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { pagesFileName } from "../model/page-file-name";
import { deletePages, pastePages, type PageRef } from "../model/pages";
import { insertBefore } from "../model/selection";
import { keepPdf } from "../platform/files";
import { stemOf, type FileActions } from "./useFileActions";
import type { Workspace } from "./useWorkspace";

type Clip = {
  /** The document the pages are from (its engine getter never changes). */
  readonly owner: Workspace["engine"];
  readonly pages: readonly PageRef[];
  readonly fileName: string;
  readonly compose: () => Promise<Uint8Array>;
};

let clip: Clip | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function keep(next: Clip): void {
  clip = next;
  for (const listener of listeners) listener();
}

export function usePageClipboard(ws: Workspace, io: FileActions) {
  const full = useSyncExternalStore(subscribe, () => clip !== null);

  const copy = () => {
    const keys = ws.selection.keys;
    const pages = ws.pages.filter((p) => keys.has(p.key));
    if (pages.length === 0) return;
    const numbers = ws.pages.flatMap((p, i) => (keys.has(p.key) ? [i + 1] : []));
    keep({
      owner: ws.engine,
      pages,
      fileName: pagesFileName(stemOf(ws.sources[0]?.file.name ?? ""), numbers),
      compose: () => io.composeQuiet(pages),
    });
  };

  const cut = () => {
    const keys = ws.selection.keys;
    copy();
    void ws.editPages("delete", (list) => deletePages(list, keys));
  };

  /** After the last selected page, or at the end. */
  const paste = () => {
    const held = clip;
    if (!held) return;
    const beforeKey = insertBefore(ws.selection, ws.order);
    if (held.owner !== ws.engine) {
      held
        .compose()
        .then((bytes) => keepPdf(bytes, held.fileName))
        .then((file) => io.add([file], beforeKey, { unsaved: true }))
        .catch(io.reportError);
      return;
    }
    let added: string[] = [];
    void ws
      .editPages("add", (list) => {
        const { pages, keys } = pastePages(list, held.pages, beforeKey);
        added = keys;
        return pages;
      })
      .then(() => ws.select(added));
  };

  return { full, copy, cut, paste };
}

const isEditable = (el: Element | null) => el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
const hasTextSelected = () => (window.getSelection()?.toString() ?? "") !== "";

/**
 * Cmd/Ctrl+X, C and V for pages. The keys are taken before the menu bar's own
 * Cut, Copy and Paste, except while typing, with text selected or in a dialog.
 */
export function usePageClipboardKeys(clipboard: { copy: () => void; cut: () => void; paste: () => void; full: boolean }, on: boolean, some: boolean) {
  const latest = useRef(clipboard);
  latest.current = clipboard;
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.repeat) return;
      if (isEditable(document.activeElement) || hasTextSelected() || document.querySelector("dialog[open]")) return;
      const { copy, cut, paste, full } = latest.current;
      const key = e.key.toLowerCase();
      const run = key === "c" && some ? copy : key === "x" && some ? cut : key === "v" && full ? paste : null;
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on, some]);
}
