// Sends bytes (a finished PDF, a page picture) with a Rust command.
// On desktop they go as the raw body. Android's IPC would turn them into a
// JSON array of numbers, which runs a large PDF out of memory, so there they
// go ahead in base64 parts (`upload_part`, src-tauri/src/ipc_body.rs) and the
// command names the upload in the `x-upload-id` header.
import { invoke } from "@tauri-apps/api/core";
import { isAndroidApp } from "./os";

/** Bytes per upload part: a multiple of 3, so no part needs base64 padding. */
export const UPLOAD_PART_BYTES = 3 * 256 * 1024;
/** Characters per String.fromCharCode call (it takes its input as arguments). */
const CHARS_PER_CALL = 0x8000;

export function toBase64(bytes: Uint8Array): string {
  const pieces: string[] = [];
  for (let at = 0; at < bytes.length; at += CHARS_PER_CALL) {
    pieces.push(String.fromCharCode(...bytes.subarray(at, at + CHARS_PER_CALL)));
  }
  return btoa(pieces.join(""));
}

/** `bytes` cut into upload parts; one empty part for no bytes. */
export function uploadParts(bytes: Uint8Array): Uint8Array[] {
  const parts: Uint8Array[] = [];
  for (let at = 0; at < bytes.length; at += UPLOAD_PART_BYTES) {
    parts.push(bytes.subarray(at, at + UPLOAD_PART_BYTES));
  }
  return parts.length > 0 ? parts : [bytes];
}

async function upload(bytes: Uint8Array): Promise<number> {
  let id: number | null = null;
  for (const part of uploadParts(bytes)) {
    id = await invoke<number>("upload_part", { id, data: toBase64(part) });
  }
  if (id === null) throw new Error("upload failed");
  return id;
}

/** Runs `command` with `bytes` as its data and `headers`. */
export async function invokeWithBytes<T>(command: string, bytes: Uint8Array, headers: Record<string, string>): Promise<T> {
  if (!isAndroidApp) return invoke<T>(command, bytes, { headers });
  const id = await upload(bytes);
  return invoke<T>(command, {}, { headers: { ...headers, "x-upload-id": String(id) } });
}
