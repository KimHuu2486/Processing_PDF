export interface GridLayout {
  columns: number;
  gap: number;
  tileWidth: number;
  /** Height of the page area. Every page is fitted into the same A4 box. */
  pageHeight: number;
  tileHeight: number;
  rowHeight: number;
}

export const A4_RATIO = 297 / 210;
const LABEL_LINE = 18;
const OVERSCAN = 2;

/** `width` is the space for tiles, without padding. Movable grids keep a second label line free. */
export function gridLayout(width: number, isMovable: boolean): GridLayout {
  const isSmall = width < 600;
  const gap = isSmall ? 8 : 16;
  const minimum = isSmall ? 88 : width < 900 ? 128 : 152;
  const columns = Math.max(isSmall ? 3 : 1, Math.floor((width + gap) / (minimum + gap)));
  const tileWidth = (width - gap * (columns - 1)) / columns;
  const pageHeight = tileWidth * A4_RATIO;
  const tileHeight = pageHeight + LABEL_LINE * (isMovable ? 2 : 1);
  return { columns, gap, tileWidth, pageHeight, tileHeight, rowHeight: tileHeight + gap };
}

export function gridPadding(width: number) {
  return width < 768 ? 16 : width < 1024 ? 24 : 32;
}

/** First row and the row after the last one to render. */
export function visibleRows(view: {
  scrollTop: number;
  height: number;
  rowHeight: number;
  rowCount: number;
}): [start: number, end: number] {
  const start = Math.floor(view.scrollTop / view.rowHeight) - OVERSCAN;
  const end = Math.ceil((view.scrollTop + view.height) / view.rowHeight) + OVERSCAN;
  return [Math.max(0, start), Math.min(view.rowCount, end)];
}

export function rangeBetween(ids: readonly string[], from: string, to: string) {
  const end = ids.indexOf(to);
  const start = ids.includes(from) ? ids.indexOf(from) : end;
  return ids.slice(Math.min(start, end), Math.max(start, end) + 1);
}

/**
 * Moves the pages so they sit before the item that is now at `index`; `index` equal to the
 * length means the end. Their own order is kept.
 */
export function moveBlock<T extends { id: string }>(
  pages: readonly T[],
  ids: ReadonlySet<string>,
  index: number,
): T[] {
  const stays = (page: T) => !ids.has(page.id);
  return [
    ...pages.slice(0, index).filter(stays),
    ...pages.filter((page) => ids.has(page.id)),
    ...pages.slice(index).filter(stays),
  ];
}

export interface DropSlot {
  row: number;
  /** May equal the column count: the gap after the last tile of a row. */
  column: number;
  index: number;
}

/** The gap nearest to a point measured from the top left corner of the first tile. */
export function dropSlot(point: { x: number; y: number }, layout: GridLayout, count: number): DropSlot {
  const lastRow = Math.max(0, Math.ceil(count / layout.columns) - 1);
  const row = Math.min(lastRow, Math.max(0, Math.floor(point.y / layout.rowHeight)));
  const inRow = Math.min(layout.columns, count - row * layout.columns);
  const isBelow = point.y >= (lastRow + 1) * layout.rowHeight;
  const nearest = Math.round(point.x / (layout.tileWidth + layout.gap));
  const column = isBelow ? inRow : Math.min(inRow, Math.max(0, nearest));
  return { row, column, index: row * layout.columns + column };
}

export const insertionIndex = (
  point: { x: number; y: number },
  layout: GridLayout,
  count: number,
) => dropSlot(point, layout, count).index;
