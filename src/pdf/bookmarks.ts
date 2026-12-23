import {
  PDFArray,
  PDFDict,
  type PDFDocument,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  type PDFObject,
  type PDFRef,
  PDFString,
} from "@cantoo/pdf-lib";

import { readNameTree } from "./nameTree";
import { resolve } from "./pageResources";

/** A view of the target page, such as `["Fit"]` or `["XYZ", left, top, zoom]`. */
export type BookmarkView = readonly [string, ...(number | null)[]];

export interface Bookmark {
  readonly title: string;
  /** Zero-based target page; null for a heading or a web link. */
  readonly pageIndex: number | null;
  readonly view?: BookmarkView;
  readonly uri?: string;
  /** Shows its children when the document opens. */
  readonly open?: boolean;
  readonly bold?: boolean;
  readonly italic?: boolean;
  /** Red, green and blue from 0 to 1. */
  readonly color?: readonly [number, number, number];
  /** Read only: it ran an action that this app does not write. */
  readonly unsupported?: true;
  readonly children: readonly Bookmark[];
}

/** Number of values after the name of each view. */
export const VIEW_VALUES: ReadonlyMap<string, number> = new Map([
  ["XYZ", 3], ["Fit", 0], ["FitH", 1], ["FitV", 1], ["FitR", 4], ["FitB", 0], ["FitBH", 1], ["FitBV", 1],
]);
export const MAX_BOOKMARK_DEPTH = 64;

const name = (value: string) => PDFName.of(value);
const ITALIC = 1;
const BOLD = 2;

export function decodeText(value: PDFObject | undefined): string | undefined {
  return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : undefined;
}

/** Reads the outline. Cycles end the branch they are in. */
export function readBookmarks(document: PDFDocument): Bookmark[] {
  const { context, catalog } = document;
  const get = (value: PDFObject | undefined) => resolve(context, value);
  const dict = (value: PDFObject | undefined) => {
    const object = get(value);
    return object instanceof PDFDict ? object : undefined;
  };
  const root = dict(catalog.get(name("Outlines")));
  if (!root) return [];

  const pages = new Map<PDFObject, number>(document.getPages().map((page, index) => [page.node, index]));
  let named: Map<string, PDFObject> | undefined;
  const lookupNamed = (key: PDFObject): PDFObject | undefined => {
    if (key instanceof PDFName) return dict(catalog.get(name("Dests")))?.get(key);
    named ??= new Map(
      readNameTree(context, dict(catalog.get(name("Names")))?.get(name("Dests")))
        .reverse()
        .map((entry) => [entry.key.asBytes().join(), entry.value]),
    );
    return named.get((key as PDFString).asBytes().join());
  };
  const target = (value: PDFObject | undefined): Pick<Bookmark, "pageIndex" | "view"> => {
    let destination = get(value);
    if (destination instanceof PDFName || destination instanceof PDFString || destination instanceof PDFHexString) {
      destination = get(lookupNamed(destination));
    }
    if (destination instanceof PDFDict) destination = get(destination.get(name("D")));
    if (!(destination instanceof PDFArray) || destination.size() === 0) return { pageIndex: null };
    const page = get(destination.get(0));
    const pageIndex = page instanceof PDFNumber ? page.asNumber() : page && pages.get(page);
    if (pageIndex === undefined || !Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pages.size) {
      return { pageIndex: null };
    }
    const kind = destination.size() > 1 ? get(destination.get(1)) : undefined;
    const count = kind instanceof PDFName ? VIEW_VALUES.get(kind.decodeText()) : undefined;
    if (!(kind instanceof PDFName) || count === undefined) return { pageIndex, view: ["Fit"] };
    const values = Array.from({ length: count }, (_, index) => {
      const part = index + 2 < (destination as PDFArray).size() ? get((destination as PDFArray).get(index + 2)) : undefined;
      return part instanceof PDFNumber ? part.asNumber() : null;
    });
    return { pageIndex, view: [kind.decodeText(), ...values] };
  };

  const seen = new Set<PDFDict>([root]);
  const read = (item: PDFDict, children: Bookmark[]): Bookmark => {
    const action = dict(item.get(name("A")));
    const kind = get(action?.get(name("S")));
    const uri = kind === name("URI") ? decodeText(get(action?.get(name("URI")))) : undefined;
    const isJump = item.has(name("Dest")) || kind === name("GoTo");
    const place = item.has(name("Dest"))
      ? target(item.get(name("Dest")))
      : kind === name("GoTo") ? target(action?.get(name("D"))) : { pageIndex: null };
    const flags = get(item.get(name("F")));
    const style = flags instanceof PDFNumber ? flags.asNumber() : 0;
    const count = get(item.get(name("Count")));
    const color = get(item.get(name("C")));
    const channels = color instanceof PDFArray ? color.asArray().map((part) => get(part)) : [];
    const isColored =
      channels.length === 3 && channels.every((part) => part instanceof PDFNumber) &&
      channels.some((part) => (part as PDFNumber).asNumber() !== 0);
    return {
      title: decodeText(get(item.get(name("Title")))) ?? "",
      ...place,
      ...(uri === undefined ? {} : { uri }),
      open: children.length > 0 && count instanceof PDFNumber && count.asNumber() > 0,
      ...(style & BOLD ? { bold: true } : {}),
      ...(style & ITALIC ? { italic: true } : {}),
      ...(isColored
        ? { color: channels.map((part) => (part as PDFNumber).asNumber()) as [number, number, number] }
        : {}),
      ...(action && !isJump && uri === undefined ? { unsupported: true as const } : {}),
      children,
    };
  };
  const list = (parent: PDFDict, depth: number): Bookmark[] => {
    const items: Bookmark[] = [];
    let item = depth < MAX_BOOKMARK_DEPTH ? dict(parent.get(name("First"))) : undefined;
    while (item && !seen.has(item)) {
      seen.add(item);
      items.push(read(item, list(item, depth + 1)));
      item = dict(item.get(name("Next")));
    }
    return items;
  };
  return list(root, 0);
}

export function someBookmark(bookmarks: readonly Bookmark[], test: (bookmark: Bookmark) => boolean): boolean {
  return bookmarks.some((bookmark) => test(bookmark) || someBookmark(bookmark.children, test));
}

/** Replaces the outline. Page indices must exist. */
export function writeBookmarks(document: PDFDocument, bookmarks: readonly Bookmark[]): void {
  const { context, catalog } = document;
  const old = catalog.get(name("Outlines"));
  const pending = [old];
  const seen = new Set<PDFObject>();
  // pdf-lib writes unreachable objects too, so old titles must be deleted.
  while (pending.length > 0) {
    const value = pending.pop();
    const item = resolve(context, value);
    if (!(item instanceof PDFDict) || seen.has(item)) continue;
    seen.add(item);
    pending.push(item.get(name("First")), item.get(name("Next")));
    if (value && value !== item) context.delete(value as PDFRef);
  }
  catalog.delete(name("Outlines"));
  if (bookmarks.length === 0) return;

  const writeList = (items: readonly Bookmark[], parent: PDFRef): { first: PDFRef; last: PDFRef; visible: number } => {
    const refs = items.map(() => context.nextRef());
    let visible = items.length;
    items.forEach((item, index) => {
      const entry = context.obj({ Title: PDFHexString.fromText(item.title), Parent: parent });
      if (index > 0) entry.set(name("Prev"), refs[index - 1]);
      if (index + 1 < refs.length) entry.set(name("Next"), refs[index + 1]);
      if (item.children.length > 0) {
        const kids = writeList(item.children, refs[index]);
        entry.set(name("First"), kids.first);
        entry.set(name("Last"), kids.last);
        entry.set(name("Count"), PDFNumber.of(item.open ? kids.visible : -kids.visible));
        if (item.open) visible += kids.visible;
      }
      if (item.pageIndex !== null) {
        const [view, ...values] = item.view ?? ["Fit"];
        const destination = context.obj([document.getPage(item.pageIndex).ref, name(view)]);
        values.forEach((value) => destination.push(value === null ? PDFNull : PDFNumber.of(value)));
        entry.set(name("Dest"), destination);
      } else if (item.uri !== undefined) {
        entry.set(name("A"), context.obj({ S: "URI", URI: PDFString.of(encodeUri(item.uri)) }));
      }
      const style = (item.bold ? BOLD : 0) | (item.italic ? ITALIC : 0);
      if (style) entry.set(name("F"), PDFNumber.of(style));
      if (item.color) entry.set(name("C"), context.obj([...item.color]));
      context.assign(refs[index], entry);
    });
    return { first: refs[0], last: refs[refs.length - 1], visible };
  };
  const root = context.nextRef();
  const { first, last, visible } = writeList(bookmarks, root);
  context.assign(root, context.obj({ Type: "Outlines", First: first, Last: last, Count: visible }));
  catalog.set(name("Outlines"), root);
}

/** URI actions hold ASCII; brackets and backslashes would end the string early. */
function encodeUri(uri: string): string {
  return uri.replace(/[^\x21-\x7e]+/g, encodeURIComponent).replace(/[()\\]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * Moves bookmarks to new page positions. A bookmark whose page is gone stays
 * only as a heading above bookmarks that remain.
 */
export function mapBookmarks(
  bookmarks: readonly Bookmark[],
  pageMap: ReadonlyMap<number, number>,
): { bookmarks: Bookmark[]; removed: boolean } {
  let removed = false;
  const mapList = (items: readonly Bookmark[]): Bookmark[] =>
    items.flatMap((item) => {
      const children = mapList(item.children);
      if (item.unsupported) removed = true;
      if (item.pageIndex === null) {
        const isEmptied = item.children.length > 0 && children.length === 0 && item.uri === undefined;
        return isEmptied ? [] : [{ ...item, children }];
      }
      const pageIndex = pageMap.get(item.pageIndex);
      if (pageIndex !== undefined) return [{ ...item, pageIndex, children }];
      removed = true;
      if (children.length === 0) return [];
      return [{ ...item, view: undefined, pageIndex: null, children }];
    });
  return { bookmarks: mapList(bookmarks), removed };
}
