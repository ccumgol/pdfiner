// Split view (M11-5): one window holds two documents side by side, each with
// its own save and undo. The pane last clicked gets the menu and toolbar
// commands. Pages dragged from one pane to the other are copied there, at
// the blue line. Closing a side only hides it; its document stays open.
import { useCallback, useRef, useState } from "react";
import { paneAt, slotAt } from "../components/thumb-slots";
import type { Messages } from "../i18n/messages";
import { pagesFileName } from "../model/page-file-name";
import { keepPdf, type DropPoint, type OpenedFile } from "../platform/files";
import type { AskPassword } from "./open-file";
import { useDocument, type Doc } from "./useDocument";
import { stemOf } from "./useFileActions";

/** Index (0 or 1) of the pane under a window point, or null. */
function paneIndexAt(at: DropPoint): 0 | 1 | null {
  const id = paneAt(at.x, at.y)?.dataset.pane;
  return id === "0" || id === "1" ? Number(id) as 0 | 1 : null;
}

/** Copies the pages `keys` of `from` into `to`, before the slot at `at`. */
async function copyPages(from: Doc, to: Doc, keys: ReadonlySet<string>, at: DropPoint) {
  const numbers = from.ws.pages.flatMap((p, i) => (keys.has(p.key) ? [i + 1] : []));
  const pages = from.ws.pages.filter((p) => keys.has(p.key));
  if (pages.length === 0) return;
  const bytes = await from.io.composeQuiet(pages);
  const stem = stemOf(from.ws.sources[0]?.file.name ?? "document");
  const file = await keepPdf(bytes, pagesFileName(stem, numbers));
  const pane = paneAt(at.x, at.y);
  await to.io.add([file], pane ? (slotAt(at.x, at.y, pane)?.beforeKey ?? null) : null, { unsaved: true });
}

export function useSplit(t: Messages, askPassword: AskPassword) {
  const docs = [useDocument(t, askPassword), useDocument(t, askPassword)] as const;
  const [split, setSplit] = useState(false);
  const [activeIndex, setActiveIndex] = useState<0 | 1>(0);
  const active = split ? docs[activeIndex] : docs[0];
  const latest = useRef(docs);
  latest.current = docs;

  const toggle = () => {
    setActiveIndex(split ? 0 : 1);
    setSplit((on) => !on);
  };

  const sendPages = (from: 0 | 1) => (keys: ReadonlySet<string>, at: DropPoint) => {
    const to = from === 0 ? 1 : 0;
    const [source, target] = [latest.current[from], latest.current[to]];
    copyPages(source, target, keys, at).catch(target.io.reportError);
  };

  /** PDFs dropped on the window go to the pane under the drop, before its blue line. */
  const onDrop = useCallback((files: OpenedFile[], at: DropPoint) => {
    const index = paneIndexAt(at) ?? 0;
    const pane = paneAt(at.x, at.y);
    const beforeKey = pane ? (slotAt(at.x, at.y, pane)?.beforeKey ?? null) : null;
    void latest.current[index].io.add(files, beforeKey);
    setActiveIndex(index);
  }, []);

  return { docs, split, toggle, active, activeIndex, setActiveIndex, sendPages, onDrop };
}
