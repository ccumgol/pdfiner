// State of the crop screen: which page is shown, the frame being edited
// (display space, not yet applied), paper choice, scope and mirroring.
// Applying turns the frame into page crops through one undoable edit.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  centerOn,
  clampRect,
  displayCrop,
  nudge as nudgeRect,
  pageSize,
  paperSize,
  rotateRect,
  rotatedSize,
  scopeKeys,
  type CropRect,
  type CropScope,
  type PaperId,
  type Size,
} from "../model/crop";
import type { PageRef } from "../model/pages";
import type { Workspace } from "./useWorkspace";

/** Breathing room added around detected content for a free frame. */
const DETECT_MARGIN_PT = 6;
const DEFAULT_CUSTOM_MM: Size = { width: 182, height: 257 };

/** Paper turned to match the page: landscape pages get a landscape frame. */
function orientedPaper(size: Size, display: Size): Size {
  const landscape = display.width > display.height;
  return landscape === size.width > size.height ? size : { width: size.height, height: size.width };
}

function centeredFrame(size: Size, display: Size, around: CropRect): CropRect {
  return centerOn(around, orientedPaper(size, display), display);
}

export function useCrop(ws: Workspace, startKey: string) {
  const [currentKey, setCurrentKey] = useState(startKey);
  const [paper, setPaperId] = useState<PaperId>("free");
  const [customMm, setCustomMmState] = useState<Size>(DEFAULT_CUSTOM_MM);
  const [scope, setScope] = useState<CropScope>("all");
  const [mirror, setMirror] = useState(false);
  const [notice, setNotice] = useState<"detectNone" | "detectFailed" | null>(null);

  const index = Math.max(0, ws.pages.findIndex((p) => p.key === currentKey));
  const page: PageRef | undefined = ws.pages[index];
  const display = useMemo(
    () => (page ? rotatedSize(pageSize(page), page.rotation) : { width: 1, height: 1 }),
    [page],
  );
  const [draft, setDraft] = useState<CropRect>(() => (page ? displayCrop(page) : { x: 0, y: 0, width: 1, height: 1 }));

  // Showing another page, or the page's crop changing, resets the frame to its crop.
  useEffect(() => {
    if (page) setDraft(displayCrop(page));
    setNotice(null);
  }, [page]);

  const resize = useCallback(
    (id: PaperId, custom: Size) => {
      const size = paperSize(id, custom);
      if (size) setDraft((d) => centeredFrame(size, display, d));
    },
    [display],
  );

  const setPaper = (id: PaperId) => {
    setPaperId(id);
    resize(id, customMm);
  };

  const setCustomMm = (mm: Size) => {
    setCustomMmState(mm);
    if (paper === "custom" && mm.width > 0 && mm.height > 0) resize("custom", mm);
  };

  const go = (delta: number) => {
    const next = ws.pages[Math.min(Math.max(index + delta, 0), ws.pages.length - 1)];
    if (next) setCurrentKey(next.key);
  };

  const targets = () => scopeKeys(ws.pages, scope, page?.key ?? currentKey, ws.selection.keys);

  const apply = () => page && ws.cropPages(targets(), page.key, draft, mirror);
  const remove = () => ws.uncropPages(targets());
  const nudge = (dx: number, dy: number) => setDraft((d) => nudgeRect(d, dx, dy, display));
  const setFrame = (r: CropRect) => setDraft(clampRect(r, display));

  /** Fits the frame to the content, as it looks after deskewing by `skew` degrees. */
  const detect = async (skew = 0) => {
    if (!page) return;
    let rect;
    try {
      ({ rect } = await ws.engine().call("detectContent", { docId: page.docId, index: page.srcIndex, skew }));
    } catch {
      setNotice("detectFailed");
      return;
    }
    if (!rect) {
      setNotice("detectNone");
      return;
    }
    const content = rotateRect(rect, page.rotation, pageSize(page));
    const size = paperSize(paper, customMm);
    const m = DETECT_MARGIN_PT;
    setDraft(
      size
        ? centeredFrame(size, display, content)
        : clampRect({ x: content.x - m, y: content.y - m, width: content.width + 2 * m, height: content.height + 2 * m }, display),
    );
    setNotice(null);
  };

  return {
    page,
    index,
    display,
    draft,
    setFrame,
    nudge,
    paper,
    setPaper,
    fixedSize: paper !== "free",
    customMm,
    setCustomMm,
    scope,
    setScope,
    mirror,
    setMirror,
    notice,
    go,
    targets,
    apply,
    remove,
    detect,
  };
}

export type CropState = ReturnType<typeof useCrop>;
