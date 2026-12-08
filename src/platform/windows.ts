// Document windows and dragging pages out of them (M10-1..3). In the app
// this calls the Rust commands (src-tauri/src/doc_window.rs, dragout.rs);
// a plain browser has one window and no file drags, so these are off there.
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { OpenedFile } from "./files";

/** True where new windows and dragging pages out are available. */
export const hasWindows = isTauri();

/** Opens a new window, empty or opening already chosen files. */
export const newWindow = (fileIds: readonly number[] = []) => invoke<void>("new_window", { files: fileIds });

/** The files this window was opened with (empty for the first window). */
export const startFiles = (): Promise<OpenedFile[]> =>
  hasWindows ? invoke<OpenedFile[]>("start_files") : Promise.resolve([]);

export const setWindowTitle = (title: string): Promise<void> =>
  hasWindows ? getCurrentWindow().setTitle(title) : Promise.resolve(void (document.title = title));

/**
 * Hands `bytes` to the system as a dragged PDF file named `fileName`.
 * Must be called while the mouse button is still held down.
 */
export const dragOut = (fileName: string, bytes: Uint8Array) =>
  invoke<void>("drag_out", bytes, { headers: { "x-file-name": encodeURIComponent(fileName) } });
