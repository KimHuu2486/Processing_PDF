// Finding text in the pieces that a PDF page is made of. No DOM, no PDF engine.

export interface SearchOptions {
  matchCase: boolean;
  /** Tell "bạn" from "ban". */
  matchMarks: boolean;
}
/** Offsets in the text of the page. */
export interface TextMatch {
  readonly start: number;
  readonly end: number;
}
export interface TextPiece {
  readonly str: string;
  readonly hasEOL: boolean;
}

/** The text of a page and where each piece starts in it. */
export function joinItems(items: readonly TextPiece[]): { text: string; starts: number[] } {
  let text = "";
  const starts = items.map(({ str, hasEOL }) => {
    const start = text.length;
    text += hasEOL ? `${str}\n` : str;
    return start;
  });
  return { text, starts };
}

/** The pieces with text among everything that PDF.js lists for a page. */
export const textPieces = (items: readonly (TextPiece | { readonly type: string })[]): TextPiece[] =>
  items.filter((item): item is TextPiece => "str" in item);

/** A letter with the marks that follow it, a run of spaces, or characters that are not shown. */
const CLUSTER = /\s+|[\u00ad\u200b-\u200d\u2060\ufeff]+|\P{M}\p{M}*|\p{M}+/gu;
const HIDDEN = /^[\u00ad\u200b-\u200d\u2060\ufeff]/;

function comparable(cluster: string, { matchCase, matchMarks }: SearchOptions): string {
  if (/^\s/.test(cluster)) return " ";
  if (HIDDEN.test(cluster)) return "";
  let text = cluster.normalize("NFKC");
  if (!matchMarks) text = text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D");
  return matchCase ? text : text.toLowerCase();
}

export function findMatches(text: string, query: string, options: SearchOptions): TextMatch[] {
  const wanted = (query.trim().match(CLUSTER) ?? []).map((cluster) => comparable(cluster, options)).join("");
  if (!wanted) return [];

  let folded = "";
  // For each character of `folded`, the cluster it comes from.
  const from: number[] = [];
  const to: number[] = [];
  for (const { 0: cluster, index } of text.matchAll(CLUSTER)) {
    const part = comparable(cluster, options);
    folded += part;
    for (let count = 0; count < part.length; count++) {
      from.push(index);
      to.push(index + cluster.length);
    }
  }

  const matches: TextMatch[] = [];
  for (let at = folded.indexOf(wanted); at >= 0; at = folded.indexOf(wanted, at + wanted.length)) {
    matches.push({ start: from[at], end: to[at + wanted.length - 1] });
  }
  return matches;
}

/** The parts of the pieces that a match covers. */
export function itemRanges({ start, end }: TextMatch, starts: readonly number[], text: string) {
  const ranges: { item: number; start: number; end: number }[] = [];
  let item = 0;
  while (item + 1 < starts.length && starts[item + 1] <= start) item++;
  for (; item < starts.length && starts[item] < end; item++) {
    const next = starts[item + 1] ?? text.length;
    // A line end belongs to no piece.
    const last = text[next - 1] === "\n" ? next - 1 : next;
    const range = { item, start: Math.max(0, start - starts[item]), end: Math.min(end, last) - starts[item] };
    if (range.end > range.start) ranges.push(range);
  }
  return ranges;
}
