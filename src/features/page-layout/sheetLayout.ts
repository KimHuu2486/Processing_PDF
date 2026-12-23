// Free of the PDF engine: the preview uses the same layout as the operations.
import type { BookletInput, NUpInput } from "./operation";

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Sheet {
  readonly width: number;
  readonly height: number;
  /** A source page, or undefined for an empty place, in each cell. */
  readonly places: ReadonlyArray<{ readonly pageIndex: number | undefined; readonly cell: Cell }>;
}

interface Size {
  readonly width: number;
  readonly height: number;
}

type Grid = Pick<NUpInput, "columns" | "rows" | "margin" | "gap">;

function cellSize({ columns, rows, margin, gap }: Grid, width: number, height: number): Size {
  return {
    width: (width - 2 * margin - (columns - 1) * gap) / columns,
    height: (height - 2 * margin - (rows - 1) * gap) / rows,
  };
}

/** Several pages on each sheet. The first page decides which way the sheets lie. */
export function nUpSheets(
  input: Grid & Pick<NUpInput, "size" | "orientation" | "order">,
  firstPage: Size,
  pageCount: number,
): Sheet[] {
  const { columns, rows, size, orientation, margin, gap, order } = input;
  const perSheet = columns * rows;
  const [short, long] = [size.width, size.height].sort((a, b) => a - b);
  const scaleOn = (width: number, height: number) => {
    const cell = cellSize(input, width, height);
    return Math.min(cell.width / firstPage.width, cell.height / firstPage.height);
  };
  const isLandscape = orientation === "auto" ? scaleOn(long, short) > scaleOn(short, long) : orientation === "landscape";
  const [width, height] = isLandscape ? [long, short] : [short, long];
  const cell = cellSize(input, width, height);
  const cellAt = (position: number): Cell => {
    const [column, row] = order === "rows"
      ? [position % columns, Math.floor(position / columns)]
      : [Math.floor(position / rows), position % rows];
    return {
      ...cell,
      x: margin + column * (cell.width + gap),
      y: height - margin - cell.height - row * (cell.height + gap),
    };
  };
  return Array.from({ length: Math.ceil(pageCount / perSheet) }, (_, sheet) => ({
    width,
    height,
    places: Array.from({ length: perSheet }, (__, position) => {
      const pageIndex = sheet * perSheet + position;
      return { pageIndex: pageIndex < pageCount ? pageIndex : undefined, cell: cellAt(position) };
    }),
  }));
}

/** Columns and rows for a number of pages, turned so that the first page becomes as large as possible. */
export function bestGrid(
  perSheet: number,
  input: Omit<Parameters<typeof nUpSheets>[0], "columns" | "rows">,
  firstPage: Size,
): Pick<NUpInput, "columns" | "rows"> {
  const short = Math.floor(Math.sqrt(perSheet));
  const long = perSheet / short;
  const scaleOf = (grid: Pick<NUpInput, "columns" | "rows">) => {
    const { cell } = nUpSheets({ ...input, ...grid }, firstPage, 1)[0].places[0];
    return Math.min(cell.width / firstPage.width, cell.height / firstPage.height);
  };
  const [wide, tall] = [{ columns: long, rows: short }, { columns: short, rows: long }];
  return scaleOf(tall) > scaleOf(wide) ? tall : wide;
}

/** Both sides of each sheet in printing order. Missing pages are blank at the end. */
export function bookletSheets(
  { size, margin, binding }: Pick<BookletInput, "size" | "margin" | "binding">,
  pageCount: number,
): Sheet[] {
  const [height, width] = [size.width, size.height].sort((a, b) => a - b);
  const cell = { y: margin, width: width / 2 - 2 * margin, height: height - 2 * margin };
  // Each folded sheet holds four pages.
  const count = Math.ceil(pageCount / 4) * 4;
  const side = (left: number, right: number): Sheet => {
    const [first, second] = binding === "left" ? [left, right] : [right, left];
    const place = (page: number, x: number) => ({
      pageIndex: page < pageCount ? page : undefined,
      cell: { ...cell, x },
    });
    return { width, height, places: [place(first, margin), place(second, width / 2 + margin)] };
  };
  return Array.from({ length: count / 4 }, (_, sheet) => [
    side(count - 1 - 2 * sheet, 2 * sheet),
    side(2 * sheet + 1, count - 2 - 2 * sheet),
  ]).flat();
}
