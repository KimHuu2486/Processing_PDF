import { type Bookmark, isSafeLink, MAX_BOOKMARK_DEPTH, VIEW_VALUES } from "../../pdf/bookmarkTree";
import { isRgbColor } from "../../pdf/color";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type BookmarksMessages = typeof import("./messages.vi").default;
export const message = messagesOf<BookmarksMessages>();

export interface ReadBookmarksInput {
  readonly file: InputFile;
}

/** What the JSON file from `read-bookmarks` holds. */
export interface BookmarkList {
  readonly pageCount: number;
  readonly bookmarks: readonly Bookmark[];
}

export const readBookmarksOperation = operationRef<ReadBookmarksInput>("read-bookmarks", () => {});

export interface WriteBookmarksInput {
  readonly file: InputFile;
  /** The complete new tree. An empty list removes all bookmarks. */
  readonly bookmarks: readonly Bookmark[];
  readonly outputName: string;
}

const MAX_BOOKMARKS = 20_000;
const MAX_TITLE_LENGTH = 1000;

function checkBookmark({ title, pageIndex, view, uri, color }: Bookmark): void {
  if (!title.trim() || title.length > MAX_TITLE_LENGTH) throw invalidInput(message("bookmarks.error.title"));
  if (uri !== undefined && !isSafeLink(uri)) throw invalidInput(message("bookmarks.error.link"));
  const isValidView =
    !view ||
    (VIEW_VALUES.get(view[0]) === view.length - 1 &&
      view.slice(1).every((value) => value === null || Number.isFinite(value)));
  const isValidPage = pageIndex === null || (Number.isInteger(pageIndex) && pageIndex >= 0);
  if (!isValidPage || !isValidView || (color && !isRgbColor(color))) throw invalidInput();
}

/** Page numbers are checked against the document by the operation itself. */
export const writeBookmarksOperation = operationRef<WriteBookmarksInput>("write-bookmarks", ({ bookmarks }) => {
  let count = 0;
  const pending = bookmarks.map((bookmark) => ({ bookmark, depth: 1 }));
  for (let next = pending.pop(); next; next = pending.pop()) {
    const { bookmark, depth } = next;
    count += 1;
    if (count > MAX_BOOKMARKS || depth > MAX_BOOKMARK_DEPTH) {
      throw invalidInput(message("bookmarks.error.too-many", { count: MAX_BOOKMARKS, depth: MAX_BOOKMARK_DEPTH }));
    }
    checkBookmark(bookmark);
    bookmark.children.forEach((child) => pending.push({ bookmark: child, depth: depth + 1 }));
  }
});
