// Dragging thumbnails out of the window (M10-2, M10-3). The page grid
// drags with pointer events (dnd-kit), which cannot leave the window, so
// when the pointer crosses the window edge the in-window drag is cancelled
// and the pages are handed to the system as a PDF file drag instead.
// The PDF is built as soon as the drag starts, so it is ready in time.
import { useCallback, useRef } from "react";
import type { DragMoveEvent } from "@dnd-kit/core";
import { pagesFileName } from "../model/page-file-name";
import type { PageRef } from "../model/pages";
import { dragOut } from "../platform/windows";
import { stemOf } from "../state/useFileActions";
import type { Workspace } from "../state/useWorkspace";

export type DragOutHandlers = {
  readonly start: (keys: ReadonlySet<string>) => void;
  /** True when the pages left the window (the in-window drag is over). */
  readonly move: (event: DragMoveEvent) => boolean;
  readonly end: () => void;
};

type Job = { readonly name: string; readonly bytes: Promise<Uint8Array> };

/** Where a mouse press or a touch (dragged after a hold on touch screens) began. */
function startOf(event: Event | null): { x: number; y: number } | null {
  if (event instanceof MouseEvent) return { x: event.clientX, y: event.clientY };
  const touch = typeof TouchEvent !== "undefined" && event instanceof TouchEvent ? event.touches[0] : undefined;
  return touch ? { x: touch.clientX, y: touch.clientY } : null;
}

/** Where the pointer is during a dnd-kit drag (window CSS pixels). */
export function pointerOf({ activatorEvent, delta }: Pick<DragMoveEvent, "activatorEvent" | "delta">): { x: number; y: number } | null {
  const start = startOf(activatorEvent);
  return start && { x: start.x + delta.x, y: start.y + delta.y };
}

const isOutside = ({ x, y }: { x: number; y: number }) =>
  x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight;

/**
 * Ends dnd-kit's drag the way Escape does. Its pointer sensor listens on the
 * document, so the key goes there (the app's own keys skip synthetic events).
 */
const cancelPointerDrag = () =>
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));

function fileNameFor(ws: Workspace, keys: ReadonlySet<string>, first: PageRef): string {
  const numbers = ws.pages.flatMap((p, i) => (keys.has(p.key) ? [i + 1] : []));
  const source = ws.sources.find((s) => s.docId === first.docId);
  return pagesFileName(stemOf(source?.file.name ?? ""), numbers);
}

export function useDragOut(
  ws: Workspace,
  composeQuiet: (pages: readonly PageRef[]) => Promise<Uint8Array>,
  onError: (err: unknown) => void,
): DragOutHandlers {
  const job = useRef<Job | null>(null);

  const start = useCallback(
    (keys: ReadonlySet<string>) => {
      const pages = ws.pages.filter((p) => keys.has(p.key));
      if (pages.length === 0) return;
      const bytes = composeQuiet(pages);
      // Reported in `move` if the pages do leave; a drag that stays inside
      // never needed them.
      bytes.catch(() => undefined);
      job.current = { name: fileNameFor(ws, keys, pages[0]), bytes };
    },
    [composeQuiet, ws],
  );

  const move = useCallback(
    (event: DragMoveEvent) => {
      const current = job.current;
      const at = pointerOf(event);
      if (!current || !at || !isOutside(at)) return false;
      job.current = null;
      cancelPointerDrag();
      current.bytes.then((bytes) => dragOut(current.name, bytes)).catch(onError);
      return true;
    },
    [onError],
  );

  const end = useCallback(() => {
    job.current = null;
  }, []);

  return { start, move, end };
}
