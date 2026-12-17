// The scan part of the wizard's import step: find scanners, keep the scan
// settings, scan, and open the result as a document.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  cancelScan,
  listScanners,
  onScanPage,
  readScanPage,
  registerScan,
  scan,
  scanFileName,
  type ScannerInfo,
  type ScanOptions,
} from "../../platform/scanner";
import type { Workspace } from "../useWorkspace";

export type ScanPhase =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "scanning"; pages: number }
  | { kind: "building" }
  | { kind: "error"; message: string };

/** Error codes the Rust side sends instead of a message. */
export const SCAN_ERROR_CODES = ["busy", "notFound", "timeout", "disconnected", "noPages", "noSource", "unsupported"] as const;
export type ScanErrorCode = (typeof SCAN_ERROR_CODES)[number];
const CANCELLED = "cancelled";

export const DPI_CHOICES = [150, 200, 300, 600] as const;
const DEFAULT_OPTIONS: ScanOptions = { scannerId: "", source: "flatbed", dpi: 300, color: "gray", duplex: false };

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Reads every scanned page and turns them into one PDF, opened as a document. */
async function openScan(ws: Workspace, pages: number, dpi: number) {
  const images: Uint8Array[] = [];
  for (let i = 0; i < pages; i++) images.push(await readScanPage(i));
  const transfer = images.map((b) => b.buffer as ArrayBuffer);
  const { bytes } = await ws.engine().call("imagesToPdf", { images, dpi }, transfer);
  const file = await registerScan(bytes, scanFileName(new Date()));
  await ws.addFiles([file], null, { unsaved: true });
}

export function useScanner(ws: Workspace) {
  const [scanners, setScanners] = useState<ScannerInfo[]>([]);
  const [options, setOptions] = useState<ScanOptions>(DEFAULT_OPTIONS);
  const [phase, setPhase] = useState<ScanPhase>({ kind: "idle" });
  const alive = useRef(true);
  useEffect(() => {
    // Set here too: React may unmount and mount again (StrictMode in development).
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const search = useCallback(async () => {
    setPhase({ kind: "searching" });
    try {
      const found = await listScanners();
      if (!alive.current) return;
      setScanners(found);
      setOptions((o) => (found.some((s) => s.id === o.scannerId) ? o : { ...o, scannerId: found[0]?.id ?? "" }));
      setPhase({ kind: "idle" });
    } catch (err) {
      if (alive.current) setPhase({ kind: "error", message: messageOf(err) });
    }
  }, []);

  useEffect(() => void search(), [search]);

  const start = useCallback(async () => {
    setPhase({ kind: "scanning", pages: 0 });
    const unlisten = await onScanPage((pages) => setPhase({ kind: "scanning", pages }));
    try {
      const result = await scan(options);
      setPhase({ kind: "building" });
      await openScan(ws, result.pages, result.dpi);
      if (alive.current) setPhase({ kind: "idle" });
    } catch (err) {
      const message = messageOf(err);
      if (alive.current) setPhase(message === CANCELLED ? { kind: "idle" } : { kind: "error", message });
    } finally {
      unlisten();
    }
  }, [options, ws]);

  const cancel = useCallback(() => {
    cancelScan().catch((err) => setPhase({ kind: "error", message: messageOf(err) }));
  }, []);

  return { scanners, options, setOptions, phase, search, start, cancel };
}

export type Scanner = ReturnType<typeof useScanner>;
