import { coreMessage, type CoreCatalog, type Message } from "../platform/messages";

export interface CopyWarning {
  readonly code: string;
  /** One-based page in the result. */
  readonly page: number;
}

const MESSAGE_KEYS: ReadonlyMap<string, keyof CoreCatalog> = new Map([
  ["link-target-removed", "core.copy.link-target-removed"],
  ["form-detached", "core.copy.form-detached"],
  ["structure-removed", "core.copy.structure-removed"],
  ["article-thread-removed", "core.copy.article-thread-removed"],
  ["page-data-removed", "core.copy.page-data-removed"],
  ["unused-resources-kept", "core.copy.unused-resources-kept"],
  ["reference-removed", "core.copy.reference-removed"],
]);

/** `1, 2, 3, 5` becomes `1–3, 5`. */
export function formatPages(pages: Iterable<number>): string {
  const ranges: [number, number][] = [];
  for (const page of [...new Set(pages)].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && page === last[1] + 1) last[1] = page;
    else ranges.push([page, page]);
  }
  return ranges.map(([start, end]) => (start === end ? `${start}` : `${start}–${end}`)).join(", ");
}

/** One message per kind of loss. Codes added to the copier later still show. */
export function describeCopyWarnings(warnings: readonly CopyWarning[]): Message[] {
  const pagesByKey = new Map<keyof CoreCatalog, number[]>();
  for (const { code, page } of warnings) {
    const key = MESSAGE_KEYS.get(code) ?? "core.copy.other";
    pagesByKey.set(key, [...(pagesByKey.get(key) ?? []), page]);
  }
  return [...pagesByKey].map(([key, pages]) => coreMessage(key, { pages: formatPages(pages) }));
}
