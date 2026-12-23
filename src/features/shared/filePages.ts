import type { ScreenPage } from "./PageGridScreen";

/** Every page of a file in its own order, for screens that only select pages. */
export const filePages = (count: number): readonly ScreenPage[] =>
  Array.from({ length: count }, (_, pageIndex) => ({ id: `page-${pageIndex}`, pageIndex }));

/** The selected pages as zero-based numbers, in the order of the file. */
export const selectedPages = (pages: readonly ScreenPage[], selected: ReadonlySet<string>): number[] =>
  pages.filter(({ id }) => selected.has(id)).map(({ pageIndex }) => pageIndex);

export const pageIds = (pageIndices: Iterable<number>): ReadonlySet<string> =>
  new Set([...pageIndices].map((pageIndex) => `page-${pageIndex}`));
