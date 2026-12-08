// Thumbnail grid with click selection and drag-to-reorder.
// Dragging a selected page moves the whole selection.
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { MouseEvent } from "react";
import { insertBeforeKey, type PageRef } from "../model/pages";
import type { Workspace } from "../state/useWorkspace";
import { PageThumb } from "./PageThumb";

const DRAG_START_DISTANCE_PX = 6;

function SortableThumb({ ws, page, number }: { ws: Workspace; page: PageRef; number: number }) {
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
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} onClick={onClick}>
      <PageThumb
        thumbs={ws.thumbs}
        page={page}
        number={number}
        selected={ws.selection.keys.has(page.key)}
      />
    </div>
  );
}

export function PageGrid({ ws }: { ws: Workspace }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_START_DISTANCE_PX } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const activeKey = String(active.id);
    const moving = ws.selection.keys.has(activeKey) ? ws.selection.keys : new Set([activeKey]);
    void ws.move(moving, insertBeforeKey(ws.order, activeKey, String(over.id)));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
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
