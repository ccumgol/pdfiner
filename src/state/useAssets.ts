// Pictures used by marks: their bytes (for saving) and a blob URL (for
// showing). Never dropped while the workspace is open, so undo can bring a
// mark back; the same picture added twice is kept once. URLs are released
// when the workspace goes away.
import { useCallback, useEffect, useRef, useState } from "react";

/** A picture added as a mark: its bytes (for saving) and a URL (for showing). */
export type Asset = { readonly bytes: Uint8Array; readonly url: string };

/** FNV-1a over the bytes; equal pictures get equal keys (then compared in full). */
function contentKey(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
  return `${bytes.length}:${(h >>> 0).toString(36)}`;
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

export function useAssets() {
  const [assets, setAssets] = useState<ReadonlyMap<string, Asset>>(new Map());
  const byContent = useRef(new Map<string, string>());
  const known = useRef(new Map<string, Asset>());
  const counter = useRef(0);

  useEffect(() => {
    const urls = known.current;
    return () => urls.forEach((a) => URL.revokeObjectURL(a.url));
  }, []);

  /** Keeps picture bytes for marks and returns their asset id. */
  const addAsset = useCallback((bytes: Uint8Array, mime: string): string => {
    const key = contentKey(bytes);
    const existing = byContent.current.get(key);
    if (existing && sameBytes(known.current.get(existing)?.bytes ?? new Uint8Array(), bytes)) return existing;
    const id = `img${Date.now().toString(36)}${++counter.current}`;
    const asset = { bytes, url: URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime })) };
    known.current.set(id, asset);
    byContent.current.set(key, id);
    setAssets(new Map(known.current));
    return id;
  }, []);

  return { assets, addAsset };
}
