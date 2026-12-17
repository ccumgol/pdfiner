// Android's Back button. MainActivity.kt asks the page first, through
// `window.__pdfinerBack`: with unsaved work the page keeps Back, asks as when
// a desktop window closes, and closes the app itself only if the answer
// allows it. Without unsaved work Android's own Back closes the app.
import { invoke } from "@tauri-apps/api/core";
import { isAndroidApp } from "./os";

/** Where MainActivity.kt looks for the page's answer. */
export type BackHost = { __pdfinerBack?: () => boolean };

export type BackHandlers = {
  /** True while there is work that would be lost. */
  hasUnsaved: () => boolean;
  /** Asks about the unsaved work; true when the app may close. */
  mayLeave: () => Promise<boolean>;
  leave: () => void;
  onError: (err: unknown) => void;
};

/** Answers Back: true when the page keeps it. Returns how to stop. */
export function onBackButton(host: BackHost, handlers: BackHandlers): () => void {
  let asking = false;
  const onBack = (): boolean => {
    // Back again while the question is open only keeps the question open.
    if (asking) return true;
    if (!handlers.hasUnsaved()) return false;
    asking = true;
    handlers
      .mayLeave()
      .then((ok) => {
        if (ok) handlers.leave();
      })
      .catch(handlers.onError)
      .finally(() => {
        asking = false;
      });
    return true;
  };
  host.__pdfinerBack = onBack;
  return () => {
    if (host.__pdfinerBack === onBack) delete host.__pdfinerBack;
  };
}

/** Closes the app (Android only; see FilesPlugin.kt `leave`). */
export const leaveApp = (): Promise<void> => invoke<void>("leave_app");

/** Answers Back in the Android app; elsewhere nothing happens. */
export function onAndroidBack(handlers: Omit<BackHandlers, "leave">): () => void {
  if (!isAndroidApp) return () => undefined;
  return onBackButton(window as BackHost, { ...handlers, leave: () => void leaveApp().catch(handlers.onError) });
}
