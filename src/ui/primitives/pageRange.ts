type Problem =
  | { ok: false; reason: "empty" | "syntax" }
  | { ok: false; reason: "outside"; page: number };

export type PageRange = { ok: true; pages: number[] } | Problem;
export type PageRanges = { ok: true; ranges: { start: number; end: number }[] } | Problem;

/** Reads `1-3, 8, 10-` as separate ranges in the typed order. `3-1` means the same as `1-3`. */
export function parsePageRanges(text: string, pageCount: number): PageRanges {
  const parts = text
    .split(/[,;]/)
    .map((part) => part.replace(/\s/g, "").replace(/[–—]/g, "-"))
    .filter(Boolean);
  if (parts.length === 0) return { ok: false, reason: "empty" };

  const ranges: { start: number; end: number }[] = [];
  for (const part of parts) {
    const match = /^(\d*)(-?)(\d*)$/.exec(part);
    if (!match || (!match[1] && !match[3])) return { ok: false, reason: "syntax" };
    const [, from, dash, to] = match;
    const first = from ? Number(from) : 1;
    const last = to ? Number(to) : dash ? Math.max(pageCount, first) : first;
    for (const page of [first, last]) {
      if (page < 1 || page > pageCount) return { ok: false, reason: "outside", page };
    }
    ranges.push({ start: Math.min(first, last), end: Math.max(first, last) });
  }
  return { ok: true, ranges };
}

/** The pages of all ranges, in the typed order without repeats, so callers can extract in that order or sort. */
export function parsePageRange(text: string, pageCount: number): PageRange {
  const result = parsePageRanges(text, pageCount);
  if (!result.ok) return result;
  const pages = new Set<number>();
  for (const { start, end } of result.ranges) {
    for (let page = start; page <= end; page += 1) pages.add(page);
  }
  return { ok: true, pages: [...pages] };
}
