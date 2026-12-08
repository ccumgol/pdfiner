// Lists kept on this computer in the browser storage (saved signatures,
// stamps). Reading skips broken entries; writing reports a full storage.

/** The list under `key`; entries `isValid` rejects are skipped. */
export function loadList<T>(storage: Pick<Storage, "getItem">, key: string, isValid: (v: unknown) => v is T): T[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isValid) : [];
  } catch (err) {
    console.warn(`saved ${key} is unreadable`, err);
    return [];
  }
}

/** Saves the list; false when the storage refused (usually full). */
export function storeList<T>(storage: Pick<Storage, "setItem">, key: string, list: readonly T[]): boolean {
  try {
    storage.setItem(key, JSON.stringify(list));
    return true;
  } catch (err) {
    console.warn(`cannot save ${key}`, err);
    return false;
  }
}
