// Thumbnail grid with click selection and drag-to-reorder.
// Dragging a selected page moves the whole selection; dragging past the
// window edge takes the pages out as a PDF (see useDragOut).
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { MouseEvent } from "react";
import { insertBeforeKey, type PageRef } from "../model/pages";
import { useMessages } from "../i18n/context";
import type { Workspace } from "../state/useWorkspace";
import { PageThumb } from "./PageThumb";
import type { DragOutHandlers } from "./useDragOut";

const DRAG_START_DISTANCE_PX = 6;

function SortableThumb({ ws, page, number }: { ws: Workspace; page: PageRef; number: number }) {
  const t = useMessages();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: page.key });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };
  const onClick = (e: MouseEvent) => {
    e.stopPropagation();
    ws.click(page.key, { toggle: e.metaKey || e.ctrlKey, range: e.shiftKey });
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} onClick={onClick} data-page-key={page.key}>
      <PageThumb
        thumbs={ws.thumbs}
        page={page}
        number={number}
        selected={ws.selection.keys.has(page.key)}
        note={page.ocr ? t.ocrBadge : undefined}
      />
    </div>
  );
}

export function PageGrid({ ws, dragOut }: { ws: Workspace; dragOut?: DragOutHandlers }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_START_DISTANCE_PX } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const movingWith = (activeKey: string) =>
    ws.selection.keys.has(activeKey) ? ws.selection.keys : new Set([activeKey]);

  const onDragStart = ({ active }: DragStartEvent) => dragOut?.start(movingWith(String(active.id)));

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    dragOut?.end();
    if (!over || active.id === over.id) return;
    const activeKey = String(active.id);
    void ws.move(movingWith(activeKey), insertBeforeKey(ws.order, activeKey, String(over.id)));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragMove={dragOut?.move}
      onDragEnd={onDragEnd}
      onDragCancel={dragOut?.end}
    >
      <SortableContext items={ws.order as string[]} strategy={rectSortingStrategy}>
        <div className="grid" onClick={ws.clearSelection}>
          {ws.pages.map((page, i) => (
            <SortableThumb key={page.key} ws={ws} page={page} number={i + 1} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
