// Free of PDF engines, for operation inputs.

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

/** Links that a bookmark may open. Everything else could run code. */
export const isSafeLink = (uri: string): boolean => /^(https?:\/\/|mailto:)[^\s]/i.test(uri) && !/[\p{Cc}\p{Cs}]/u.test(uri);
