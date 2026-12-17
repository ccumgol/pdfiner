// Files opened lately, for the File menu (src-tauri/src/recent.rs). A plain
// browser cannot reopen a file by itself, so it has none.
import { invoke } from "@tauri-apps/api/core";
import { isDesktopApp } from "./os";
import { listen } from "@tauri-apps/api/event";
import type { OpenedFile } from "./files";

export type RecentFile = { readonly path: string; readonly name: string; readonly folder: string };

const CHANGED_EVENT = "recent-changed";

export const hasRecent = isDesktopApp;

export const recentFiles = () => invoke<RecentFile[]>("recent_files");
/** Puts opened files at the top of the list. */
export const noteRecent = (files: readonly OpenedFile[]): Promise<void> =>
  hasRecent ? invoke<void>("note_recent", { ids: files.map((f) => f.id) }) : Promise.resolve();
/** Opens a file of the list again; fails when it was moved or deleted. */
export const openRecent = (path: string) => invoke<OpenedFile>("open_recent", { path });
export const clearRecent = () => invoke<void>("clear_recent");
/** Calls `handler` when any window changed the list. */
export const onRecentChanged = (handler: () => void) => listen(CHANGED_EVENT, () => handler());
