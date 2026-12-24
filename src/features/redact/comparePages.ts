import type { DisplayedBox } from "../../pdf/coveredText";
import { readCoveredText } from "../../pdf/coveredText";
import { UNKNOWN } from "../../pdf/fontCleaner";
import { withPdfReader } from "../../pdf/render";
import type { InputFile } from "../../platform/job";

/** Pixels that differ clearly. Both pages are drawn by the same engine, so there should be none. */
const MAX_DIFFERENT = 8;
const CLEARLY = 96;

/** Icons have no text. If more of a page has none, it could not be searched or copied any more. */
const MAX_UNKNOWN = 0.1;

/** True if `now` is `old`, or begins with it, apart from a few characters without a text. */
function isSameText(old: string, now: string, mayGoOn: boolean): boolean {
  let unknown = 0;
  let at = 0;
  let index = 0;
  for (; index < now.length && (at < old.length || now[index] === UNKNOWN); index += 1) {
    if (now[index] === old[at]) at += 1;
    else if (now[index] !== UNKNOWN) return false;
    else {
      unknown += 1;
      // The letter made up from the old number is missing in `old` if it was a space.
      if (old[at] !== now[index + 1]) at += 1;
    }
  }
  return at >= old.length && (mayGoOn || index === now.length) && unknown <= MAX_UNKNOWN * now.length;
}

const compact = (text: string) => text.replace(/\s+/g, "");
const NO_BOXES: readonly DisplayedBox[] = [];

/** A few pages that together show every changed font. */
function choosePages(fonts: readonly ReadonlySet<number>[], usable: (index: number) => boolean): Set<number> {
  const chosen = new Set<number>();
  for (const pages of fonts) {
    if ([...pages].some((index) => chosen.has(index))) continue;
    const page = [...pages].find(usable);
    if (page !== undefined) chosen.add(page);
  }
  return chosen;
}

/**
 * Finds pages of the result that do not read or look like the source, because a
 * font did not survive its cleaning or because the file means something else to
 * viewers than to this program.
 */
export async function findChangedPages(
  source: InputFile,
  result: InputFile,
  { texts, kept, withFields, fonts }: {
    /** Visible text of each page of the source. */
    readonly texts: readonly string[];
    readonly kept: readonly number[];
    /** Pages whose fields became content, so that they have more text than before. */
    readonly withFields: ReadonlySet<number>;
    /** Pages of each changed font. */
    readonly fonts: readonly ReadonlySet<number>[];
  },
  isComparable: (index: number) => boolean,
  signal: AbortSignal,
): Promise<{ changed: Set<number>; texts: Map<number, string> }> {
  const changed = new Set<number>();
  const found = new Map<number, string>();
  await withPdfReader(result, async (after) => {
    for (const index of kept) {
      signal.throwIfAborted();
      const { rest } = await after.withPage(index, (page) => readCoveredText(page, NO_BOXES));
      found.set(index, rest);
      if (!isSameText(compact(texts[index]), compact(rest), withFields.has(index))) changed.add(index);
    }
    const compared = choosePages(fonts, isComparable);
    if (compared.size === 0) return;
    await withPdfReader(source, async (before) => {
      for (const index of compared) {
        signal.throwIfAborted();
        const read = (reader: typeof before) => reader.render(index, { scale: 1 }, async (canvas) =>
          canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data);
        const [a, b] = [await read(before), await read(after)];
        let different = 0;
        if (a && b && a.length === b.length) {
          for (let at = 0; at < a.length; at += 4) {
            if (Math.max(Math.abs(a[at] - b[at]), Math.abs(a[at + 1] - b[at + 1]), Math.abs(a[at + 2] - b[at + 2])) > CLEARLY) different += 1;
          }
        } else different = Infinity;
        if (different <= MAX_DIFFERENT) continue;
        changed.add(index);
        // Other pages with the same fonts were not looked at.
        for (const pages of fonts) if (pages.has(index)) pages.forEach((page) => changed.add(page));
      }
    });
  });
  return { changed, texts: found };
}
