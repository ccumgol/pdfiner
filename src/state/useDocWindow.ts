// Per-window document setup (M10-1): opens the files this window was
// started with, names the window after its document, Cmd/Ctrl+N for a new
// window, and adds dropped PDFs where they land on the page grid.
import { useEffect } from "react";
import { onPdfDropped, type DropPoint, type OpenedFile } from "../platform/files";
import { hasWindows, newWindow, setWindowTitle, startFiles } from "../platform/windows";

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
};

export function useDocWindow({ names, add, onDrop, appName, menuKeys, onError }: Options) {
  useEffect(() => {
    startFiles()
      .then((files) => (files.length > 0 ? add(files) : undefined))
      .catch(onError);
    // Only once, when the window opens.
  }, []);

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
