// Text recognition through the system's engine (src-tauri/src/ocr). Not
// available in a plain browser.
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { PictureLine } from "../model/ocr";

export const hasOcr = isTauri();

export type Recognized = { lines: PictureLine[]; missingKorean: boolean };

/** Recognizes the text on a page picture (PNG). */
export const recognize = (png: Uint8Array) => invoke<Recognized>("ocr_image", png);
