// Thumbnail grid with click selection and drag-to-move. Dragging a selected
// page moves the whole selection; a blue line shows where the pages will go,
// both for pages moved here and for PDFs dragged in from elsewhere. Dragging
// past the window edge takes the pages out as a PDF (see useDragOut).
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { useEffect, useState, type MouseEvent } from "react";
import { useMessages } from "../i18n/context";
import { firstStill, type DropSlot } from "../model/drop-slot";
import { insertBeforeKey, type PageRef } from "../model/pages";
import { onFileDragOver } from "../platform/files";
import type { Workspace } from "../state/useWorkspace";
import { PageThumb } from "./PageThumb";
import { slotAt } from "./thumb-slots";
import { pointerOf, type DragOutHandlers } from "./useDragOut";

const DRAG_START_DISTANCE_PX = 6;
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

/** The blue line for PDFs dragged over the window from outside. */
function useFileDragSlot(): DropSlot | null {
  const [slot, setSlot] = useState<DropSlot | null>(null);
  useEffect(() => {
    const unlisten = onFileDragOver((at) => setSlot(at ? slotAt(at.x, at.y) : null));
    return () => void unlisten.then((fn) => fn());
  }, []);
  return slot;
}

type Props = {
  ws: Workspace;
  dragOut?: DragOutHandlers;
  /** One column (the page sidebar) instead of rows. */
  vertical?: boolean;
  thumbWidth?: number;
  /** The page shown in the middle (sidebar), outlined. */
  currentKey?: string | null;
  /** A click (open = false) or double-click (open = true) on a thumbnail. */
  onActivate?: (key: string, open: boolean) => void;
};

export function PageGrid({ ws, dragOut, vertical = false, thumbWidth, currentKey, onActivate }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_START_DISTANCE_PX } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [active, setActive] = useState<{ key: string; count: number } | null>(null);
  const [moveSlot, setMoveSlot] = useState<DropSlot | null>(null);
  const fileSlot = useFileDragSlot();
  const slot = moveSlot ?? fileSlot;

  const movingWith = (activeKey: string) =>
    ws.selection.keys.has(activeKey) ? ws.selection.keys : new Set([activeKey]);

  const onDragStart = ({ active: a }: DragStartEvent) => {
    const moving = movingWith(String(a.id));
    setActive({ key: String(a.id), count: moving.size });
    dragOut?.start(moving);
  };

  const onDragMove = (event: DragMoveEvent) => {
    if (dragOut?.move(event)) return setMoveSlot(null);
    const at = pointerOf(event);
    setMoveSlot(at ? slotAt(at.x, at.y) : null);
  };

  const finish = () => {
    setActive(null);
    setMoveSlot(null);
    dragOut?.end();
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    const activeKey = String(a.id);
    const moving = movingWith(activeKey);
    const target = moveSlot;
    finish();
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
        <div className={`grid ${vertical ? "vertical" : ""}`} onClick={ws.clearSelection}>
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
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={null}>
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
