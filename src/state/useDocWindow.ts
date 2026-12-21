// Per-window document setup (M10-1): opens the files this window was
// started with, names the window after its document, Cmd/Ctrl+N for a new
// window, and adds dropped PDFs where they land on the page grid.
import { useEffect } from "react";
import { onPdfDropped, type DropPoint, type OpenedFile } from "../platform/files";
import { hasWindows, newWindow, onFilesToOpen, setWindowTitle, startFiles } from "../platform/windows";

type Add = (files: OpenedFile[], beforeKey?: string | null) => Promise<void>;
type Drop = (files: OpenedFile[], at: DropPoint) => void;

type Options = {
  /** Names of the open files, for the window title. */
  names: string;
  /** Opens the files the window was started with. */
  add: Add;
  /** PDFs dropped on the window at a point. */
  onDrop: Drop;
  appName: string;
  /** The native menu has Cmd/Ctrl+N, so the key is not handled here. */
  menuKeys: boolean;
  onError: (err: unknown) => void;
  /** This window has no document yet. */
  empty: boolean;
};

export function useDocWindow({ names, add, onDrop, appName, menuKeys, onError, empty }: Options) {
  useEffect(() => {
    startFiles()
      .then((files) => (files.length > 0 ? add(files) : undefined))
      .catch(onError);
    // Only once, when the window opens.
  }, []);

  // Files opened from Finder or Explorer: each is a document of its own; the
  // first one comes here when this window is still empty. Android has one
  // window, so its "Open with" PDFs come here as the Open button's files do.
  useEffect(
    () =>
      onFilesToOpen((files) => {
        if (!hasWindows) return void add(files).catch(onError);
        const [first, ...rest] = files;
        const others = empty ? rest : files;
        if (empty && first) add([first]).catch(onError);
        for (const f of others) newWindow([f.id]).catch(onError);
      }, onError),
    [add, empty, onError],
  );

  useEffect(() => {
    const unlisten = onPdfDropped(onDrop);
    return () => void unlisten.then((fn) => fn());
  }, [onDrop]);

  useEffect(() => {
    setWindowTitle(names ? `${names} — ${appName}` : appName).catch(onError);
  }, [names, appName, onError]);

  useEffect(() => {
    if (!hasWindows || menuKeys) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "n") return;
      e.preventDefault();
      newWindow().catch(onError);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onError, menuKeys]);
}
