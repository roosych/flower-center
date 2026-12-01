"use client";

import {
  DndContext, type DragEndEvent, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * A list whose rows are dragged by a handle (mouse, touch or keyboard). `onMove` gets the ids in their
 * new order; nest one inside a row for a second level that sorts on its own.
 */
export function SortableList({
  ids,
  sortable,
  onMove,
  children,
  className = "divide-y",
  grid,
}: {
  ids: (number | string)[];
  sortable: boolean;
  onMove: (ids: (number | string)[]) => void;
  children: React.ReactNode;
  className?: string;
  /** Rows wrap into a grid (photos): moved in two dimensions. */
  grid?: boolean;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!sortable) return <div className={className}>{children}</div>;

  const move = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onMove(arrayMove(ids, ids.indexOf(active.id), ids.indexOf(over.id)));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={move}>
      <SortableContext items={ids} strategy={grid ? rectSortingStrategy : verticalListSortingStrategy}>
        <div className={className}>{children}</div>
      </SortableContext>
    </DndContext>
  );
}

/** One row of a `SortableList`; `children` gets the drag handle to place (null when sorting is off). */
export function SortableRow({
  id,
  sortable,
  children,
  className = "bg-card",
}: {
  id: number | string;
  sortable: boolean;
  children: (handle: React.ReactNode) => React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("sortable");
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !sortable });
  const handle = sortable ? (
    <button
      ref={setActivatorNodeRef}
      type="button"
      aria-label={t("drag")}
      className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
      {...attributes}
      {...listeners}
    >
      <GripVerticalIcon className="size-4" />
    </button>
  ) : null;

  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn("relative", className, isDragging && "z-10 shadow-lg ring-1 ring-primary/30")}>
      {children(handle)}
    </div>
  );
}
