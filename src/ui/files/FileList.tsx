import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type Modifier,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, CircleAlert, CircleCheck, Ellipsis, GripVertical, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "../../lib/cn";
import { useIsCompact } from "../lib/useMediaQuery";
import { Icon, type IconComponent } from "../primitives/Icon";
import { IconButton } from "../primitives/IconButton";
import { Menu, type MenuItemData } from "../primitives/Menu";
import { useStrings } from "../uiContext";
import { FileName } from "./FileName";

export interface FileListItem {
  id: string;
  name: string;
  /** Page count, size or batch progress. */
  detail?: string;
  /** Why this file failed. */
  problem?: string;
  isDone?: boolean;
  /** First page, drawn to fill a 40 x 52 box. */
  thumbnail?: ReactNode;
  /** Frequent actions: buttons in the row, or entries of its menu where there is no room. */
  actions?: readonly { id: string; label: string; icon: IconComponent; onAction: () => void }[];
  /** Extra entries of the row's menu. */
  menu?: readonly MenuItemData[];
}

export interface FileListProps {
  items: readonly FileListItem[];
  /** Leave out when the order does not matter. */
  onMove?: (from: number, to: number) => void;
  onRemove?: (id: string) => void;
  isDisabled?: boolean;
  /** `large` for photos, where the content decides the order. */
  thumbnailSize?: "small" | "large";
}

const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

interface RowProps {
  item: FileListItem;
  index: number;
  count: number;
  isMovable: boolean;
  isDisabled: boolean;
  isCompact: boolean;
  hasLargeThumbnail: boolean;
  onStep: (from: number, to: number) => void;
  onRemove?: () => void;
}

function FileRow({
  item,
  index,
  count,
  isMovable,
  isDisabled,
  isCompact,
  hasLargeThumbnail,
  onStep,
  onRemove,
}: RowProps) {
  const strings = useStrings();
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({ id: item.id, disabled: !isMovable || isDisabled });
  const menu: MenuItemData[] = [
    ...(isCompact ? (item.actions ?? []) : []),
    ...(item.menu ?? []),
    ...(isCompact && onRemove
      ? [{ id: "remove", label: strings.files.remove, icon: X, onAction: onRemove }]
      : []),
  ];

  return (
    <li
      ref={setNodeRef}
      data-file-id={item.id}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
      }}
      className={cn(
        "relative flex min-w-0 items-center border-b border-border bg-surface py-2 pr-1 first:rounded-t-[5px] last:rounded-b-[5px] last:border-b-0 md:pl-1",
        !isMovable && "pl-3 md:pl-3",
        isDragging && "z-10 rounded-md border-transparent shadow-overlay",
      )}
    >
      {isMovable && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={strings.files.handle(item.name)}
          disabled={isDisabled}
          className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-md hover:bg-text/8 disabled:cursor-default disabled:opacity-40"
        >
          <Icon icon={GripVertical} />
        </button>
      )}
      {item.thumbnail && (
        <span
          className={cn(
            "relative mr-2 shrink-0 overflow-hidden rounded-sm bg-white ring-1 ring-border md:ml-2",
            hasLargeThumbnail ? "h-24 w-18" : "h-13 w-10",
          )}
        >
          {item.thumbnail}
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-center md:gap-x-2">
        <div className="min-w-0 basis-full md:flex-1">
          <FileName name={item.name} className="pr-2 font-medium md:pr-0" />
          {!isCompact && <RowDetail item={item} />}
        </div>
        {isCompact && (
          // As wide as its longest word; the buttons take the next line when that is too much.
          <div className="min-w-min flex-1 [overflow-wrap:normal]">
            <RowDetail item={{ ...item, problem: undefined }} />
          </div>
        )}
        <div className="ml-auto flex shrink-0">
          {isMovable && (
            <>
              <IconButton
                label={strings.files.moveUp(item.name)}
                icon={ArrowUp}
                isDisabled={isDisabled || index === 0}
                onPress={() => onStep(index, index - 1)}
              />
              <IconButton
                label={strings.files.moveDown(item.name)}
                icon={ArrowDown}
                isDisabled={isDisabled || index === count - 1}
                onPress={() => onStep(index, index + 1)}
              />
            </>
          )}
          {!isCompact &&
            item.actions?.map(({ id, label, icon, onAction }) => (
              <IconButton
                key={id}
                label={`${label}: ${item.name}`}
                icon={icon}
                isDisabled={isDisabled}
                onPress={onAction}
              />
            ))}
          {!isCompact && onRemove && (
            <IconButton
              label={strings.files.removeFile(item.name)}
              icon={X}
              isDisabled={isDisabled}
              onPress={onRemove}
            />
          )}
          {menu.length > 0 && (
            <Menu
              title={strings.files.more(item.name)}
              sections={[{ id: "file", items: menu }]}
              trigger={
                <IconButton
                  label={strings.files.more(item.name)}
                  icon={Ellipsis}
                  isDisabled={isDisabled}
                />
              }
            />
          )}
        </div>
        {/* A reason needs the full width of the row, not the space left by the buttons. */}
        {isCompact && item.problem && (
          <div className="basis-full pr-2 pb-1">
            <RowDetail item={item} />
          </div>
        )}
      </div>
    </li>
  );
}

function RowDetail({ item }: { item: FileListItem }) {
  if (item.problem) {
    return (
      <p className="flex items-start gap-1 text-sm text-danger">
        <CircleAlert aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
        <span className="min-w-0">{item.problem}</span>
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1 text-sm text-text-2">
      {item.isDone && (
        <CircleCheck aria-hidden size={16} strokeWidth={1.75} className="shrink-0 text-success" />
      )}
      <span className="min-w-0">{item.detail}</span>
    </p>
  );
}

export function FileList({
  items,
  onMove,
  onRemove,
  isDisabled = false,
  thumbnailSize = "small",
}: FileListProps) {
  const strings = useStrings();
  const isCompact = useIsCompact();
  const list = useRef<HTMLUListElement>(null);
  const [announcement, setAnnouncement] = useState("");
  /** Row to focus when the pressed button is gone or disabled after the change. */
  const focusRow = useRef<number | null>(null);
  const isMovable = onMove !== undefined && items.length > 1;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useLayoutEffect(() => {
    if (focusRow.current === null) return;
    const row = list.current?.children[Math.min(focusRow.current, items.length - 1)];
    focusRow.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && !(active as HTMLButtonElement).disabled) return;
    const buttons = [...(row?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    buttons.at(-1)?.focus();
  }, [items]);

  const nameOf = (id: UniqueIdentifier) => items.find((item) => item.id === id)?.name ?? "";
  const placeOf = (id: UniqueIdentifier) => items.findIndex((item) => item.id === id) + 1;
  const text = strings.files;
  const announcements: Announcements = {
    onDragStart: ({ active }) => text.lifted(nameOf(active.id), placeOf(active.id), items.length),
    onDragOver: ({ active, over }) =>
      over ? text.moved(nameOf(active.id), placeOf(over.id), items.length) : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? text.dropped(nameOf(active.id), placeOf(over.id), items.length)
        : text.dragCancelled(nameOf(active.id)),
    onDragCancel: ({ active }) => text.dragCancelled(nameOf(active.id)),
  };

  const step = (from: number, to: number) => {
    focusRow.current = to;
    onMove?.(from, to);
    setAnnouncement(text.moved(items[from]!.name, to + 1, items.length));
  };

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[verticalOnly]}
        accessibility={{ announcements, screenReaderInstructions: { draggable: text.instructions } }}
        onDragEnd={({ active, over }) => {
          if (over && active.id !== over.id) onMove?.(placeOf(active.id) - 1, placeOf(over.id) - 1);
        }}
      >
        <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
          <ul
            ref={list}
            aria-label={text.label}
            className="min-w-0 rounded-md border border-border bg-surface"
          >
            {items.map((item, index) => (
              <FileRow
                key={item.id}
                item={item}
                index={index}
                count={items.length}
                isMovable={isMovable}
                isDisabled={isDisabled}
                isCompact={isCompact}
                hasLargeThumbnail={thumbnailSize === "large"}
                onStep={step}
                onRemove={
                  onRemove &&
                  (() => {
                    focusRow.current = index;
                    onRemove(item.id);
                  })
                }
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}
