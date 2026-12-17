// Closing a window or quitting with unsaved work. In the app the window
// waits for an answer before it closes, and the Rust side knows which
// windows have unsaved work (src-tauri/src/unsaved.rs) so quitting and
// updating can wait for them. A browser can only show its own warning.
import { invoke } from "@tauri-apps/api/core";
import { isDesktopApp } from "./os";
import { getCurrentWindow } from "@tauri-apps/api/window";

const inApp = isDesktopApp;

/** Asks `mayClose` before this window closes. Returns how to stop asking. */
export function onWindowClose(mayClose: () => Promise<boolean>): () => void {
  if (!inApp) return () => undefined;
  const unlisten = getCurrentWindow().onCloseRequested(async (event) => {
    if (!(await mayClose())) event.preventDefault();
  });
  return () => void unlisten.then((fn) => fn());
}

/** Brings this window to the front, so its question is seen. */
export async function showThisWindow(): Promise<void> {
  if (!inApp) return;
  const win = getCurrentWindow();
  await win.unminimize();
  await win.setFocus();
}

/** Tells the app whether this window has unsaved work. */
export const reportUnsaved = async (unsaved: boolean): Promise<void> => {
  if (inApp) await invoke<void>("set_unsaved", { unsaved });
};

/** True when any window has unsaved work. */
export const anyUnsaved = (): Promise<boolean> => (inApp ? invoke<boolean>("any_unsaved") : Promise.resolve(false));

/** The browser's own "leave this page?" warning; does nothing in the app. */
export function warnBeforeLeaving(): () => void {
  if (inApp) return () => undefined;
  const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
  window.addEventListener("beforeunload", onLeave);
  return () => window.removeEventListener("beforeunload", onLeave);
}
