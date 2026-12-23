export type PageRange =
  | { ok: true; pages: number[] }
  | { ok: false; reason: "empty" | "syntax" }
  | { ok: false; reason: "outside"; page: number };

/**
 * Reads `1-3, 8, 10-`. Pages keep the typed order without repeats, so callers can extract in
 * that order or sort. A reversed range such as `3-1` means the same pages as `1-3`.
 */
export function parsePageRange(text: string, pageCount: number): PageRange {
  const parts = text
    .split(/[,;]/)
    .map((part) => part.replace(/\s/g, "").replace(/[–—]/g, "-"))
    .filter(Boolean);
  if (parts.length === 0) return { ok: false, reason: "empty" };

  const pages = new Set<number>();
  for (const part of parts) {
    const match = /^(\d*)(-?)(\d*)$/.exec(part);
    if (!match || (!match[1] && !match[3])) return { ok: false, reason: "syntax" };
    const [, from, dash, to] = match;
    const first = from ? Number(from) : 1;
    const last = to ? Number(to) : dash ? Math.max(pageCount, first) : first;
    for (const page of [first, last]) {
      if (page < 1 || page > pageCount) return { ok: false, reason: "outside", page };
    }
    for (let page = Math.min(first, last); page <= Math.max(first, last); page += 1) {
      pages.add(page);
    }
  }
  return { ok: true, pages: [...pages] };
}
