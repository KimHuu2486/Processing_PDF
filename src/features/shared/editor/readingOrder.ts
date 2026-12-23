import type { Box } from "./boxMath";

export interface Placed {
  readonly pageIndex: number;
  readonly box: Box;
}

/** Page by page, row by row, left to right. Things belong to one row if the first of them covers their middle. */
export function readingOrder<T extends Placed>(items: readonly T[]): T[] {
  const middle = ({ box }: T) => box.y + box.height / 2;
  const rest = [...items].sort((a, b) => a.pageIndex - b.pageIndex || a.box.y - b.box.y || a.box.x - b.box.x);
  const ordered: T[] = [];
  while (rest.length > 0) {
    const [first] = rest;
    const isInRow = (item: T) => item === first || (item.pageIndex === first.pageIndex && middle(item) <= first.box.y + first.box.height);
    const end = rest.findIndex((item) => !isInRow(item));
    ordered.push(...rest.splice(0, end < 0 ? rest.length : end).sort((a, b) => a.box.x - b.box.x));
  }
  return ordered;
}
