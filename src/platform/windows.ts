// Document windows and dragging pages out of them (M10-1..3). In the app
// this calls the Rust commands (src-tauri/src/doc_window.rs, dragout.rs);
// a plain browser has one window and no file drags, so these are off there.
import { invoke } from "@tauri-apps/api/core";
import { isAndroidApp, isDesktopApp } from "./os";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { OpenedFile } from "./files";

const OPEN_EVENT = "open-files";

declare global {
  interface Window {
    /** Called by FilesPlugin.kt when another Android app sends PDFiner a PDF. */
    __pdfinerViewed?: () => void;
  }
}

/** PDFs another Android app sent with "Open with" (FilesPlugin.kt copies them in). */
const viewedFiles = () => invoke<OpenedFile[]>("viewed_files");

/** True where new windows and dragging pages out are available. */
export const hasWindows = isDesktopApp;

/** The window the app started with (a browser has only that one). */
export const isFirstWindow = () => !hasWindows || getCurrentWindow().label === "main";

/** Files the system asked to open while this window runs ("Open with", double-click). */
export const onFilesToOpen = (handler: (files: OpenedFile[]) => void, onError: (err: unknown) => void): (() => void) => {
  if (isAndroidApp) {
    window.__pdfinerViewed = () => void viewedFiles().then((files) => files.length > 0 && handler(files)).catch(onError);
    return () => void delete window.__pdfinerViewed;
  }
  if (!hasWindows) return () => undefined;
  const unlisten = getCurrentWindow().listen<OpenedFile[]>(OPEN_EVENT, ({ payload }) => handler(payload));
  return () => void unlisten.then((fn) => fn());
};

/** Opens a new window, empty or opening already chosen files. */
export const newWindow = (fileIds: readonly number[] = []) => invoke<void>("new_window", { files: fileIds });

/** The files this window was opened with (on Android: the PDF the app was started with). */
export const startFiles = (): Promise<OpenedFile[]> => {
  if (isAndroidApp) return viewedFiles();
  return hasWindows ? invoke<OpenedFile[]>("start_files") : Promise.resolve([]);
};

export const setWindowTitle = (title: string): Promise<void> =>
  hasWindows ? getCurrentWindow().setTitle(title) : Promise.resolve(void (document.title = title));

/**
 * Hands `bytes` to the system as a dragged PDF file named `fileName`.
 * Must be called while the mouse button is still held down.
 */
export const dragOut = (fileName: string, bytes: Uint8Array) =>
  invoke<void>("drag_out", bytes, { headers: { "x-file-name": encodeURIComponent(fileName) } });
