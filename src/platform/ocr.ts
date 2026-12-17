// Text recognition through the system's engine (src-tauri/src/ocr). Not
// available in a plain browser.
import { invoke } from "@tauri-apps/api/core";
import { isDesktopApp } from "./os";
import type { PictureLine } from "../model/ocr";

export const hasOcr = isDesktopApp;

export type Recognized = { lines: PictureLine[]; missingKorean: boolean };

/** Recognizes the text on a page picture (PNG). */
export const recognize = (png: Uint8Array) => invoke<Recognized>("ocr_image", png);
