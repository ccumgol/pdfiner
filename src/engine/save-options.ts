// mupdf's options for saving: compression, passwords and what others may do
// with the file.
import { PdfOpsError } from "./errors";

const BASE = "garbage,compress";
const CIPHER = "encrypt=aes-256";
const OWNER_PASSWORD_BYTES = 24;

/** Permission bits of the PDF format: what stays allowed in a locked file. */
const ALLOW = { print: 1 << 2, copy: 1 << 4, accessibility: 1 << 9, printSharp: 1 << 11 } as const;
/** Every permission off; the format wants its reserved bits set. */
const NOTHING_ALLOWED = -3904;
/** Reading, printing and copying text only: no changes, notes, form entries or page moves. */
export const LOCKED_PERMISSIONS = Object.values(ALLOW).reduce((sum, bit) => sum | bit, NOTHING_ALLOWED);

/**
 * The options are "key=value" pairs split at commas, so a comma would cut
 * the password short.
 */
function checkPassword(password: string): void {
  if (password === "" || password.includes(",")) {
    throw new PdfOpsError("bad-password", "A password must not be empty or contain a comma");
  }
}

/** A password nobody knows: a locked copy is not meant to be unlocked (the original is kept). */
export function randomOwnerPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(OWNER_PASSWORD_BYTES));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** `password` is needed to open the file; with a `lock` (its owner password) the file may not be changed. */
export function saveOptions(password?: string, lock?: string): string {
  if (password !== undefined) checkPassword(password);
  const user = password === undefined ? [] : [`user-password=${password}`];
  if (lock !== undefined) return [BASE, CIPHER, ...user, `owner-password=${lock}`, `permissions=${LOCKED_PERMISSIONS}`].join(",");
  return password === undefined ? BASE : [BASE, CIPHER, ...user, `owner-password=${password}`].join(",");
}
