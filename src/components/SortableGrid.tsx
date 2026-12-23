import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronLeft, ChevronRight, GripVertical } from "lucide-react";
import { useMemo, type ReactNode } from "react";

import { cn } from "../lib/cn";
import { useI18n } from "../platform/i18n";
import { IconButton } from "./Button";

interface SortableItemProps<T> {
  item: T;
  id: string;
  index: number;
  count: number;
  label: string;
  renderItem: (item: T, index: number) => ReactNode;
  onMove: (from: number, to: number) => void;
  disabled: boolean;
}

function SortableItem<T>({
  item,
  id,
  index,
  count,
  label,
  renderItem,
  onMove,
  disabled,
}: SortableItemProps<T>) {
  const { t } = useI18n();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    isDragging,
  } = useSortable({
    id,
    disabled,
    attributes: { roleDescription: t("core.sort.role") },
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      className={cn(
        "relative min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm",
        isDragging && "z-10 border-brand-500 opacity-80 shadow-lg",
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-xs font-medium text-slate-500">
          {index + 1} / {count}
        </span>
        <div className="flex items-center gap-1">
          <IconButton
            variant="ghost"
            className="size-11"
            aria-label={t("core.sort.previous", { label })}
            isDisabled={disabled || index === 0}
            onPress={() => onMove(index, index - 1)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton
            variant="ghost"
            className="size-11"
            aria-label={t("core.sort.next", { label })}
            isDisabled={disabled || index === count - 1}
            onPress={() => onMove(index, index + 1)}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </IconButton>
          {/* A native button: React Aria buttons stop the key events that
              dnd-kit listens for on the document. */}
          <button
            ref={setActivatorNodeRef}
            type="button"
            className="inline-flex size-11 cursor-grab touch-none items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
            disabled={disabled}
            {...attributes}
            {...listeners}
            aria-label={t("core.sort.handle", { label })}
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      {renderItem(item, index)}
    </li>
  );
}

export interface SortableGridProps<T> {
  items: readonly T[];
  getId: (item: T) => string;
  getLabel: (item: T, index: number) => string;
  onReorder: (items: T[]) => void;
  renderItem: (item: T, index: number) => ReactNode;
  label?: string;
  className?: string;
  disabled?: boolean;
}

export function SortableGrid<T>({
  items,
  getId,
  getLabel,
  onReorder,
  renderItem,
  label,
  className,
  disabled = false,
}: SortableGridProps<T>) {
  const { t } = useI18n();
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const ids = useMemo(() => items.map(getId), [items, getId]);

  const move = (from: number, to: number) => {
    if (disabled || to < 0 || to >= items.length || from === to) {
      return;
    }
    onReorder(arrayMove([...items], from, to));
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (disabled || !over || active.id === over.id) {
      return;
    }

    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex >= 0 && newIndex >= 0) {
      onReorder(arrayMove([...items], oldIndex, newIndex));
    }
  };

  const labelForId = (id: UniqueIdentifier) => {
    const index = items.findIndex((item) => getId(item) === String(id));
    return index >= 0 ? getLabel(items[index], index) : t("core.sort.item");
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{
        screenReaderInstructions: {
          draggable: t("core.sort.instructions"),
        },
        announcements: {
          onDragStart: ({ active }) =>
            t("core.sort.picked", { label: labelForId(active.id) }),
          onDragOver: ({ over }) =>
            over
              ? t("core.sort.over", { target: labelForId(over.id) })
              : t("core.sort.over-nothing"),
          onDragEnd: ({ active, over }) =>
            over
              ? t("core.sort.dropped", {
                  label: labelForId(active.id),
                  target: labelForId(over.id),
                })
              : t("core.sort.unchanged", { label: labelForId(active.id) }),
          onDragCancel: ({ active }) =>
            t("core.sort.cancelled", { label: labelForId(active.id) }),
        },
      }}
    >
      <SortableContext items={ids}>
        <ul
          aria-label={label ?? t("core.sort.label")}
          className={cn(
            "grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
            className,
          )}
        >
          {items.map((item, index) => {
            const id = getId(item);
            return (
              <SortableItem
                key={id}
                id={id}
                item={item}
                index={index}
                count={items.length}
                label={getLabel(item, index)}
                renderItem={renderItem}
                onMove={move}
                disabled={disabled}
              />
            );
          })}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
