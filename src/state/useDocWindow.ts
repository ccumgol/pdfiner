// Per-window document setup (M10-1): opens the files this window was
// started with, names the window after its document, Cmd/Ctrl+N for a new
// window, and adds dropped PDFs where they land on the page grid.
import { useEffect } from "react";
import { onPdfDropped, type DropPoint, type OpenedFile } from "../platform/files";
import { hasWindows, newWindow, setWindowTitle, startFiles } from "../platform/windows";
import type { Workspace } from "./useWorkspace";

type Add = (files: OpenedFile[], beforeKey?: string | null) => Promise<void>;

/**
 * The page a drop goes before: the thumbnail under the point (its right
 * half means after it), or null for the end of the document.
 */
export function pageKeyAt({ x, y }: DropPoint): string | null {
  const thumb = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-page-key]");
  if (!thumb) return null;
  const box = thumb.getBoundingClientRect();
  if (x < box.left + box.width / 2) return thumb.dataset.pageKey ?? null;
  const next = thumb.nextElementSibling;
  return next instanceof HTMLElement ? (next.dataset.pageKey ?? null) : null;
}

export function useDocWindow(ws: Workspace, add: Add, appName: string, onError: (err: unknown) => void) {
  useEffect(() => {
    startFiles()
      .then((files) => (files.length > 0 ? add(files) : undefined))
      .catch(onError);
    // Only once, when the window opens.
  }, []);

  useEffect(() => {
    const unlisten = onPdfDropped((files, at) => void add(files, pageKeyAt(at)));
    return () => void unlisten.then((fn) => fn());
  }, [add]);

  const names = ws.sources.map((s) => s.file.name).join(" + ");
  useEffect(() => {
    setWindowTitle(names ? `${names} — ${appName}` : appName).catch(onError);
  }, [names, appName, onError]);

  useEffect(() => {
    if (!hasWindows) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "n") return;
      e.preventDefault();
      newWindow().catch(onError);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onError]);
}
