// Scanner access for the scan clean-up wizard. In the app this calls the
// Rust commands (src-tauri/src/scanner); a plain browser has no scanners.
import { invoke } from "@tauri-apps/api/core";
import { isDesktopApp } from "./os";
import { listen } from "@tauri-apps/api/event";
import type { OpenedFile } from "./files";

export type ScannerInfo = { id: string; name: string };
export type ScanSource = "flatbed" | "feeder";
export type ColorMode = "color" | "gray" | "blackWhite";
export type ScanOptions = { scannerId: string; source: ScanSource; dpi: number; color: ColorMode; duplex: boolean };
export type ScanResult = { pages: number; dpi: number };

const SCAN_PAGE_EVENT = "scan-page";

/** Scanning needs the desktop app. */
export const scannerAvailable = isDesktopApp;

export const listScanners = () => invoke<ScannerInfo[]>("list_scanners");

/** Resolves when the scanner has finished; pages are then read with `readScanPage`. */
export const scan = (options: ScanOptions) => invoke<ScanResult>("scan", { options });

export const cancelScan = () => invoke<void>("cancel_scan");

export const readScanPage = async (index: number): Promise<Uint8Array> =>
  new Uint8Array(await invoke<ArrayBuffer>("read_scan_page", { index }));

/** Keeps the PDF made from the last scan and registers it like an opened file. */
export const registerScan = (bytes: Uint8Array, fileName: string) =>
  invoke<OpenedFile>("register_scan", bytes, { headers: { "x-file-name": encodeURIComponent(fileName) } });

/** Called with the number of pages received so far, while scanning. */
export const onScanPage = (handler: (count: number) => void) =>
  listen<number>(SCAN_PAGE_EVENT, (event) => handler(event.payload));

const pad = (n: number) => String(n).padStart(2, "0");

/** `scan-2026-12-07-2215.pdf` for the local time `date`. */
export function scanFileName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `scan-${day}-${pad(date.getHours())}${pad(date.getMinutes())}.pdf`;
}
