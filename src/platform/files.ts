// File access for the UI. In the app this calls the Rust commands
// (src-tauri/src/files.rs); in a plain browser it falls back to
// browser-files.ts so the UI can be developed and tested there.
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "@tauri-apps/plugin-dialog";
import * as browser from "./browser-files";
import { dialogLabels, isAndroidApp, isDesktopApp } from "./os";
import { invokeWithBytes } from "./upload";

export type OpenedFile = { id: number; name: string; path: string };
export type SaveTarget = { id: number; path: string };
/** Where files were dropped, in CSS pixels of the window. */
export type DropPoint = { x: number; y: number };
type Dropped = { files: OpenedFile[]; x: number; y: number };

const DROPPED_EVENT = "pdf-dropped";

/** A Google Fonts family as the font search lists it. */
/** `weights`: the upright weights the family has (400 is always one), lightest first. */
export type GoogleFont = { family: string; category: string; korean: boolean; popularity: number; weights: number[] };

const tauri = {
  openPdfDialog: () => invoke<OpenedFile[]>("open_pdf_dialog"),

  readOpened: async (id: number): Promise<Uint8Array> =>
    new Uint8Array(await invoke<ArrayBuffer>("read_opened", { id })),

  /** `finalCopy` suggests a name ending in "_final" instead of "_edited". */
  pickSaveTarget: (sourceId: number, finalCopy = false) => invoke<SaveTarget | null>("pick_save_target", { sourceId, finalCopy }),

  overwriteTarget: (sourceId: number) => invoke<SaveTarget | null>("overwrite_target", { sourceId }),

  writePdf: (target: SaveTarget, bytes: Uint8Array) =>
    invokeWithBytes<void>("write_pdf", bytes, { "x-target-id": String(target.id) }),

  pickOutputFolder: (sourceId: number) => invoke<SaveTarget | null>("pick_output_folder", { sourceId }),

  /** Writes a split file into the folder; never overwrites. Returns the final path. */
  writePdfInFolder: (folder: SaveTarget, fileName: string, bytes: Uint8Array) =>
    invokeWithBytes<string>("write_pdf_in_folder", bytes, { "x-folder-id": String(folder.id), "x-file-name": encodeURIComponent(fileName) }),

  /** Writes one exported page picture (.png or .jpg) into the folder; never overwrites. Returns the final path. */
  writePictureInFolder: (folder: SaveTarget, fileName: string, bytes: Uint8Array) =>
    invokeWithBytes<string>("write_picture_in_folder", bytes, { "x-folder-id": String(folder.id), "x-file-name": encodeURIComponent(fileName) }),

  /** PDFs dropped onto this window (already registered on the Rust side). */
  onPdfDropped: (handler: (files: OpenedFile[], at: DropPoint) => void) =>
    // This window only: a plain `listen` hears what is sent to the other windows too.
    getCurrentWindow().listen<Dropped>(DROPPED_EVENT, ({ payload }) => handler(payload.files, { x: payload.x, y: payload.y })),

  /** Where files being dragged over this window are (null when they leave or drop). */
  onFileDragOver: (handler: (at: DropPoint | null) => void) =>
    getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "leave" || payload.type === "drop") return handler(null);
      const ratio = window.devicePixelRatio || 1;
      handler({ x: payload.position.x / ratio, y: payload.position.y / ratio });
    }),

  /** `answers` names the buttons where the system would not say them in the app's language (Android). */
  confirmDialog: (message: string, title?: string, answers?: { yes: string; no: string }) =>
    ask(message, { title, kind: "warning", ...(answers ? dialogLabels(answers.yes, answers.no) : {}) }),

  /** A question with two named answers; true for `yes`. */
  chooseDialog: (message: string, title: string, yes: string, no: string) =>
    ask(message, { title, kind: "info", okLabel: yes, cancelLabel: no }),

  /** Opens the file just written to `target` for editing in this window; null where that cannot be done. */
  keepSaved: (target: SaveTarget) => invoke<OpenedFile>("keep_saved", { targetId: target.id }) as Promise<OpenedFile | null>,

  /** The Google Fonts families (M7-6), downloaded the first time and kept for a week. */
  googleFontsList: () => invoke<GoogleFont[]>("google_fonts_list"),

  /** A Google Fonts family's font file in one weight (400 is regular), downloaded once and then kept. */
  googleFontFile: (family: string, weight: number) =>
    invoke<ArrayBuffer>("google_font_file", { family, weight }).then((b) => new Uint8Array(b)),

  /** Keeps PDF bytes made in the app (pages from the other side of split view) like an opened file. */
  keepPdf: (bytes: Uint8Array, fileName: string) =>
    invokeWithBytes<OpenedFile>("keep_pdf", bytes, { "x-file-name": encodeURIComponent(fileName) }),
};

const impl: typeof tauri = isTauri() ? tauri : browser;

/** Google Fonts need the desktop app (a web page cannot fetch the font files). */
export const canUseGoogleFonts = isDesktopApp;

/** Android hands finished PDFs to other apps through the share sheet. */
export const canShare = isAndroidApp;

/** Opens the system share sheet with the PDF `bytes` named `fileName` (Android). */
export const sharePdf = (fileName: string, bytes: Uint8Array) =>
  invokeWithBytes<void>("share_pdf", bytes, { "x-file-name": encodeURIComponent(fileName) });

/** Save As can go on editing the new file (not in a browser, where saving downloads). */
export const canKeepSaved = isTauri();

export const {
  openPdfDialog,
  readOpened,
  pickSaveTarget,
  overwriteTarget,
  writePdf,
  pickOutputFolder,
  writePdfInFolder,
  writePictureInFolder,
  onPdfDropped,
  onFileDragOver,
  confirmDialog,
  chooseDialog,
  keepSaved,
  googleFontsList,
  googleFontFile,
  keepPdf,
} = impl;
