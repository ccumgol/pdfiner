// Lists kept on this computer (signatures, stamps, favourite tools), shared
// by everything that shows them: a change in a dialog appears in the tool
// bar at once, and in the other windows through the storage event.
import { useSyncExternalStore } from "react";
import { TOOL_ICONS } from "../components/marks/tool-icons";
import type { MarkTool } from "../i18n/marks-messages";
import { FAV_TOOLS_KEY, loadFavTools, storeFavTools } from "../model/fav-tools";
import { loadSignatures, SIGNATURES_KEY, storeSignatures } from "../model/signatures";
import { loadStamps, STAMPS_KEY, storeStamps } from "../model/stamps";

type SavedList<T> = {
  readonly get: () => readonly T[];
  /** Changes the list everywhere; false when the computer refused to keep it (it still applies until the app closes). */
  readonly set: (list: readonly T[]) => boolean;
  readonly subscribe: (onChange: () => void) => () => void;
};

function savedList<T>(key: string, load: () => readonly T[], store: (list: readonly T[]) => boolean): SavedList<T> {
  let current: readonly T[] | null = null;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());
  const onStorage = (e: StorageEvent) => {
    if (e.key !== key) return;
    current = load();
    tell();
  };
  return {
    get: () => (current ??= load()),
    set: (list) => {
      current = list;
      const kept = store(list);
      tell();
      return kept;
    },
    subscribe: (onChange) => {
      if (listeners.size === 0) window.addEventListener("storage", onStorage);
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
        if (listeners.size === 0) window.removeEventListener("storage", onStorage);
      };
    },
  };
}

const ALL_TOOLS = Object.keys(TOOL_ICONS) as MarkTool[];

export const signatureList = savedList(SIGNATURES_KEY, () => loadSignatures(localStorage), (l) => storeSignatures(localStorage, l));
export const stampList = savedList(STAMPS_KEY, () => loadStamps(localStorage), (l) => storeStamps(localStorage, l));
export const favToolList = savedList(FAV_TOOLS_KEY, () => loadFavTools(localStorage, ALL_TOOLS), (l) => storeFavTools(localStorage, l));

export const useSavedList = <T>(list: SavedList<T>) => useSyncExternalStore(list.subscribe, list.get);
