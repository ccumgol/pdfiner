// When the app looks for a new version (macOS, where PDFiner is downloaded
// directly; the Microsoft Store updates the Windows app). It asks GitHub at
// most once a day, and only when the person has not turned it off.

export const LAST_CHECK_KEY = "pdfiner.lastUpdateCheck";
export const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;

/** True when an automatic check is due: allowed, and the last one was a day ago or never. */
export function checkIsDue(enabled: boolean, lastCheck: number | null, now: number): boolean {
  if (!enabled) return false;
  if (lastCheck === null || !Number.isFinite(lastCheck)) return true;
  // A clock set back makes the last check look ahead of now: check again.
  return now - lastCheck >= CHECK_EVERY_MS || now < lastCheck;
}

/** The time of the last check as kept, or null when there is none or it is unreadable. */
export function readLastCheck(storage: Pick<Storage, "getItem">): number | null {
  const raw = storage.getItem(LAST_CHECK_KEY);
  const value = raw === null ? NaN : Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Download progress as a whole percentage, or null while the size is unknown. */
export function percentDone(received: number, total: number | undefined): number | null {
  if (!total || total <= 0) return null;
  return Math.min(100, Math.floor((received / total) * 100));
}
