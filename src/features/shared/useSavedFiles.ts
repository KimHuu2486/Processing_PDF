import { useCallback, useState } from "react";

import type { ResultFile } from "../../platform/useJob";

const NONE: ReadonlySet<string> = new Set();

/** Remembers which results were downloaded. They count as saved only once all of them were. */
export function useSavedFiles(files: readonly ResultFile[]) {
  const [saved, setSaved] = useState(NONE);
  return {
    isSaved: files.length > 0 && files.every(({ url }) => saved.has(url)),
    /** One file by its address, or all of them, for example in a ZIP. */
    markSaved(url?: string) {
      const urls = url === undefined ? files.map((file) => file.url) : [url];
      setSaved((current) => new Set([...current, ...urls]));
    },
    forgetSaved: useCallback(() => setSaved(NONE), []),
  };
}

/** The address of the file that a click downloads. */
export const downloadedUrl = (target: EventTarget): string | null =>
  (target as Element).closest("a[download]")?.getAttribute("href") ?? null;
