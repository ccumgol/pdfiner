// Thumbnail grid with click and box selection (see useMarquee) and drag-to-move. Dragging a selected
// page moves the whole selection; a blue line shows where the pages will go,
// both for pages moved here and for PDFs dragged in from elsewhere. Dragging
// past the window edge takes the pages out as a PDF (see useDragOut).
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { useEffect, useRef, useState, type MouseEvent, type RefObject } from "react";
import { useMessages } from "../i18n/context";
import { firstStill, type DropSlot } from "../model/drop-slot";
import { insertBeforeKey, type PageRef } from "../model/pages";
import { onFileDragOver, type DropPoint } from "../platform/files";
import type { Workspace } from "../state/useWorkspace";
import { PageThumb, THUMB_WIDTH_PX } from "./PageThumb";
import { columnsIn } from "../model/thumb-size";
import { useElementSize } from "./useElementSize";
import { useMarquee } from "./useMarquee";
import { paneAt, slotAt } from "./thumb-slots";
import { pointerOf, type DragOutHandlers } from "./useDragOut";

const DRAG_START_DISTANCE_PX = 6;
/** On a touch screen a page is dragged after a short hold, so a swipe still scrolls the list. */
const TOUCH_HOLD_MS = 250;
const TOUCH_HOLD_TOLERANCE_PX = 8;
const touchScreen = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
/** Between columns in the sidebar (App.css .grid.columns). */
const SIDEBAR_GAP_PX = 8;
/** Thumbnails stay put while dragging; the blue line shows the place. */
const noShift = () => null;

type ThumbProps = {
  ws: Workspace;
  page: PageRef;
  number: number;
  line?: DropSlot["side"];
  current: boolean;
  widthPx?: number;
  onActivate?: (key: string, open: boolean) => void;
};

function SortableThumb({ ws, page, number, line, current, widthPx, onActivate }: ThumbProps) {
  const t = useMessages();
  const { attributes, listeners, setNodeRef, isDragging } = useSortable({ id: page.key });
  const onClick = (e: MouseEvent) => {
    e.stopPropagation();
    ws.click(page.key, { toggle: e.metaKey || e.ctrlKey, range: e.shiftKey });
    onActivate?.(page.key, false);
  };
  const onDoubleClick = (e: MouseEvent) => {
    e.stopPropagation();
    onActivate?.(page.key, true);
  };
  return (
    <div
      ref={setNodeRef}
      className={`grid-item ${line ? `drop-${line}` : ""} ${current ? "is-current" : ""}`}
      style={{ opacity: isDragging ? 0.4 : 1 }}
      {...attributes}
      {...listeners}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      data-page-key={page.key}
    >
      <PageThumb
        thumbs={ws.thumbs}
        page={page}
        number={number}
        selected={ws.selection.keys.has(page.key)}
        note={page.ocr ? t.ocrBadge : undefined}
        widthPx={widthPx}
      />
    </div>
  );
}

/** Pages dragged from the other pane of split view are over this point (or gone: null). */
const PAGES_OVER = "pdfiner:pages-over";
const announcePagesOver = (at: DropPoint | null) => window.dispatchEvent(new CustomEvent(PAGES_OVER, { detail: at }));

const paneOf = (grid: RefObject<HTMLElement | null>) => grid.current?.closest<HTMLElement>(".doc-pane") ?? null;

/** The blue line for PDFs dragged in from outside, or pages from the other pane, over this grid's pane. */
function useIncomingSlot(grid: RefObject<HTMLElement | null>): DropSlot | null {
  const [slot, setSlot] = useState<DropSlot | null>(null);
  useEffect(() => {
    const show = (at: DropPoint | null) => {
      const own = paneOf(grid);
      setSlot(at && own && paneAt(at.x, at.y) === own ? slotAt(at.x, at.y, own) : null);
    };
    const onPages = (e: Event) => show((e as CustomEvent<DropPoint | null>).detail);
    window.addEventListener(PAGES_OVER, onPages);
    const unlisten = onFileDragOver(show);
    return () => {
      window.removeEventListener(PAGES_OVER, onPages);
      void unlisten.then((fn) => fn());
    };
  }, [grid]);
  return slot;
}

type Props = {
  ws: Workspace;
  dragOut?: DragOutHandlers;
  /** The page sidebar: closer together, and one column when no more fit. */
  sidebar?: boolean;
  thumbWidth?: number;
  /** The page shown in the middle (sidebar), outlined. */
  currentKey?: string | null;
  /** A click (open = false) or double-click (open = true) on a thumbnail. */
  onActivate?: (key: string, open: boolean) => void;
  /** Split view: pages dropped on the other pane, at a window point. */
  onSendPages?: (keys: ReadonlySet<string>, at: DropPoint) => void;
};

export function PageGrid({ ws, dragOut, sidebar = false, thumbWidth = THUMB_WIDTH_PX, currentKey, onActivate, onSendPages }: Props) {
  const pointer = useSensor(PointerSensor, { activationConstraint: { distance: DRAG_START_DISTANCE_PX } });
  const mouse = useSensor(MouseSensor, { activationConstraint: { distance: DRAG_START_DISTANCE_PX } });
  const touch = useSensor(TouchSensor, { activationConstraint: { delay: TOUCH_HOLD_MS, tolerance: TOUCH_HOLD_TOLERANCE_PX } });
  const keyboard = useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates });
  const sensors = useSensors(...(touchScreen ? [touch, mouse] : [pointer]), keyboard);
  const [active, setActive] = useState<{ key: string; count: number } | null>(null);
  const [moveSlot, setMoveSlot] = useState<DropSlot | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const incoming = useIncomingSlot(gridRef);
  const slot = moveSlot ?? incoming;
  const { width } = useElementSize(gridRef);
  const vertical = sidebar && columnsIn(width, thumbWidth, SIDEBAR_GAP_PX) === 1;
  const box = useMarquee(gridRef, ws, vertical);
  // Where the pointer is while it is over the other pane (split view).
  const peerAt = useRef<DropPoint | null>(null);

  const movingWith = (activeKey: string) =>
    ws.selection.keys.has(activeKey) ? ws.selection.keys : new Set([activeKey]);

  const onDragStart = ({ active: a }: DragStartEvent) => {
    const moving = movingWith(String(a.id));
    setActive({ key: String(a.id), count: moving.size });
    dragOut?.start(moving);
  };

  const toPeer = (at: DropPoint | null) => {
    if (peerAt.current === null && at === null) return;
    peerAt.current = at;
    announcePagesOver(at);
  };

  const onDragMove = (event: DragMoveEvent) => {
    if (dragOut?.move(event)) {
      toPeer(null);
      return setMoveSlot(null);
    }
    const at = pointerOf(event);
    const own = paneOf(gridRef);
    const pane = at ? paneAt(at.x, at.y) : null;
    if (at && onSendPages && pane && own && pane !== own) {
      setMoveSlot(null);
      return toPeer(at);
    }
    toPeer(null);
    setMoveSlot(at ? slotAt(at.x, at.y, own) : null);
  };

  const finish = () => {
    setActive(null);
    setMoveSlot(null);
    toPeer(null);
    dragOut?.end();
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    const activeKey = String(a.id);
    const moving = movingWith(activeKey);
    const target = moveSlot;
    const peer = peerAt.current;
    finish();
    if (peer && onSendPages) return onSendPages(moving, peer);
    if (target) return void ws.move(moving, firstStill(ws.order, target.beforeKey, moving));
    // Keyboard moves have no pointer: use the page they reached.
    if (!over || a.id === over.id) return;
    void ws.move(moving, insertBeforeKey(ws.order, activeKey, String(over.id)));
  };

  const activePage = active ? ws.pages.find((p) => p.key === active.key) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={finish}
    >
      <SortableContext items={ws.order as string[]} strategy={noShift}>
        <div ref={gridRef} className={`grid ${sidebar ? (vertical ? "vertical" : "columns") : ""}`} onClick={ws.clearSelection}>
          {ws.pages.map((page, i) => (
            <SortableThumb
              key={page.key}
              ws={ws}
              page={page}
              number={i + 1}
              line={slot?.anchor === page.key ? slot.side : undefined}
              current={page.key === currentKey}
              widthPx={thumbWidth}
              onActivate={onActivate}
            />
          ))}
          {box && <div className="marquee" style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }} />}
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={null} className="drag-overlay">
        {activePage && active && (
          <div className="drag-ghost">
            <PageThumb
              thumbs={ws.thumbs}
              page={activePage}
              number={ws.order.indexOf(active.key) + 1}
              selected
              widthPx={thumbWidth}
            />
            {active.count > 1 && <span className="drag-count">{active.count}</span>}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
