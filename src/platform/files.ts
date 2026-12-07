// Thin wrappers over the Rust file commands (src-tauri/src/files.rs).
import { invoke } from "@tauri-apps/api/core";

export type OpenedFile = { id: number; name: string; path: string };
export type SaveTarget = { id: number; path: string };

export function openPdfDialog(): Promise<OpenedFile[]> {
  return invoke<OpenedFile[]>("open_pdf_dialog");
}

export async function readOpened(id: number): Promise<Uint8Array> {
  const buf = await invoke<ArrayBuffer>("read_opened", { id });
  return new Uint8Array(buf);
}

export function pickSaveTarget(sourceId: number): Promise<SaveTarget | null> {
  return invoke<SaveTarget | null>("pick_save_target", { sourceId });
}

export function overwriteTarget(sourceId: number): Promise<SaveTarget> {
  return invoke<SaveTarget>("overwrite_target", { sourceId });
}

export function writePdf(target: SaveTarget, bytes: Uint8Array): Promise<void> {
  return invoke("write_pdf", bytes, { headers: { "x-target-id": String(target.id) } });
}
