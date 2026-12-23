import { type Bookmark, MAX_BOOKMARK_DEPTH } from "../../pdf/bookmarkTree";

export type BookmarkContent = Omit<Bookmark, "children">;

/** A tree as a list in reading order: what is inside an entry follows it with a greater depth. */
export interface BookmarkItem {
  readonly id: string;
  /** 0 for the top level. */
  readonly depth: number;
  readonly content: BookmarkContent;
}

type Items = readonly BookmarkItem[];

export function flatten(bookmarks: readonly Bookmark[]): Items {
  const items: BookmarkItem[] = [];
  const add = (list: readonly Bookmark[], depth: number) => {
    for (const { children, ...content } of list) {
      items.push({ id: crypto.randomUUID(), depth, content });
      add(children, depth + 1);
    }
  };
  add(bookmarks, 0);
  return items;
}

export function toTree(items: Items): Bookmark[] {
  const roots: Bookmark[] = [];
  const levels: Bookmark[][] = [roots];
  for (const { depth, content } of items) {
    const children: Bookmark[] = [];
    levels[depth].push({ ...content, children });
    levels.length = depth + 1;
    levels.push(children);
  }
  return roots;
}

/** Index after the entry and everything inside it. */
export function endOf(items: Items, index: number): number {
  let end = index + 1;
  while (end < items.length && items[end].depth > items[index].depth) end += 1;
  return end;
}

/** The entry before it on the same level and in the same parent, or -1. */
function previousSibling(items: Items, index: number): number {
  for (let at = index - 1; at >= 0; at -= 1) {
    if (items[at].depth === items[index].depth) return at;
    if (items[at].depth < items[index].depth) return -1;
  }
  return -1;
}

/** Ids of the entries around this one. */
export function parentsOf(items: Items, index: number): string[] {
  const parents: string[] = [];
  for (let at = index - 1, { depth } = items[index]; at >= 0 && depth > 0; at -= 1) {
    if (items[at].depth >= depth) continue;
    parents.push(items[at].id);
    depth = items[at].depth;
  }
  return parents;
}

/** Swaps two neighbouring blocks: `[start, middle)` and `[middle, end)`. */
const swap = (items: Items, start: number, middle: number, end: number): Items => [
  ...items.slice(0, start),
  ...items.slice(middle, end),
  ...items.slice(start, middle),
  ...items.slice(end),
];

const shift = (items: Items, start: number, end: number, by: 1 | -1): Items =>
  items.map((item, index) => (index >= start && index < end ? { ...item, depth: item.depth + by } : item));

// Each change returns the same list when it is not possible, so a button can tell.

export function move(items: Items, index: number, by: 1 | -1): Items {
  const end = endOf(items, index);
  if (by === -1) {
    const previous = previousSibling(items, index);
    return previous < 0 ? items : swap(items, previous, index, end);
  }
  return items[end]?.depth === items[index].depth ? swap(items, index, end, endOf(items, end)) : items;
}

/** Into the entry before it. */
export function indent(items: Items, index: number): Items {
  const end = endOf(items, index);
  const deepest = items.slice(index, end).reduce((depth, item) => Math.max(depth, item.depth), 0);
  if (previousSibling(items, index) < 0 || deepest + 1 >= MAX_BOOKMARK_DEPTH) return items;
  return shift(items, index, end, 1);
}

/** Out of its parent, to the place right after it. */
export function outdent(items: Items, index: number): Items {
  const { depth } = items[index];
  if (depth === 0) return items;
  let parent = index;
  while (items[parent].depth >= depth) parent -= 1;
  const end = endOf(items, index);
  return swap(shift(items, index, end, -1), index, end, endOf(items, parent));
}

export function insertAfter(items: Items, index: number, content: BookmarkContent) {
  const item = { id: crypto.randomUUID(), depth: items[index]?.depth ?? 0, content };
  const at = index < 0 ? items.length : endOf(items, index);
  return { item, items: [...items.slice(0, at), item, ...items.slice(at)] };
}

export const remove = (items: Items, index: number): Items => [
  ...items.slice(0, index),
  ...items.slice(endOf(items, index)),
];

export const update = (items: Items, index: number, change: Partial<BookmarkContent>): Items =>
  items.map((item, at) => (at === index ? { ...item, content: { ...item.content, ...change } } : item));

export function visible(items: Items, collapsed: ReadonlySet<string>) {
  const shown: { item: BookmarkItem; index: number; hasChildren: boolean }[] = [];
  let hiddenBelow = Infinity;
  items.forEach((item, index) => {
    if (item.depth > hiddenBelow) return;
    hiddenBelow = collapsed.has(item.id) ? item.depth : Infinity;
    shown.push({ item, index, hasChildren: (items[index + 1]?.depth ?? 0) > item.depth });
  });
  return shown;
}
