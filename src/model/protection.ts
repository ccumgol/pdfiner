// The password a saved file gets. By default ("keep") a file opened with a
// password is saved with the same one; the user may instead save without
// one, or choose a new one. Passwords stay in memory only.

export type Protection =
  | { readonly mode: "keep" }
  | { readonly mode: "none" }
  | { readonly mode: "new"; readonly password: string };

export const KEEP: Protection = { mode: "keep" };

/** The password to save with, given the passwords the open files were opened with. */
export function savePassword(protection: Protection, opened: readonly { readonly password?: string }[]): string | undefined {
  if (protection.mode === "new") return protection.password;
  if (protection.mode === "none") return undefined;
  return opened.find((s) => s.password !== undefined)?.password;
}

export type PasswordProblem = "empty" | "comma" | "mismatch";

/** Why a new password cannot be used, or null when it can. */
export function passwordProblem(password: string, again: string): PasswordProblem | null {
  if (password === "") return "empty";
  // Save options are split at commas (see savePdf), so a comma cannot be carried.
  if (password.includes(",")) return "comma";
  if (password !== again) return "mismatch";
  return null;
}
