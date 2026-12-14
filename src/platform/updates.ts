// New versions on macOS through the Tauri updater: releases on GitHub carry a
// latest.json naming the newest version and its signed download. The app
// checks it, downloads and verifies the update, then restarts. Windows gets
// its updates from the Microsoft Store, so nothing here runs there.
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { isMac } from "./menu";

/** The app can update itself here (the Mac app; not Windows, not a browser). */
export const canUpdate = isTauri() && isMac;

/** Only the first window looks for updates, so several windows do not each ask. */
export const isUpdateWindow = () => canUpdate && getCurrentWindow().label === "main";

export type FoundUpdate = {
  readonly version: string;
  readonly current: string;
  /** Release notes, as written for the release. */
  readonly notes: string;
  /** Downloads, checks the signature and installs; `onProgress` gets bytes so far and the total when known. */
  readonly install: (onProgress: (received: number, total: number | undefined) => void) => Promise<void>;
  /** Lets go of the update without installing it. */
  readonly dismiss: () => Promise<void>;
};

function wrap(update: Update): FoundUpdate {
  return {
    version: update.version,
    current: update.currentVersion,
    notes: update.body ?? "",
    install: async (onProgress) => {
      let received = 0;
      let total: number | undefined;
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength;
        if (event.event === "Progress") received += event.data.chunkLength;
        onProgress(received, total);
      });
    },
    dismiss: () => update.close(),
  };
}

/** The newer version on offer, or null when this one is the newest. */
export async function findUpdate(): Promise<FoundUpdate | null> {
  const update = await check();
  return update ? wrap(update) : null;
}

/** Restarts into the version just installed. */
export const restart = () => relaunch();
