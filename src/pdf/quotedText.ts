/** Finds places that repeat a removed text. Free of PDF engines. */

const normalize = (text: string) => text.normalize("NFKC").toLowerCase();
const wordsOf = (text: string) => normalize(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Without spaces and punctuation: writers split and space text in different ways. */
export const compactText = (text: string): string => wordsOf(text).join("");

/** Addresses hold escapes, and rich notes hold markup. */
function unescapeText(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&#(?:x([0-9a-f]{1,6})|(\d{1,7}));/gi, (entity, hex?: string, decimal?: string) => {
      const code = hex ? parseInt(hex, 16) : Number(decimal);
      return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    })
    .replace(/(?:%[0-9a-f]{2})+/gi, (escapes) => {
      try {
        return decodeURIComponent(escapes);
      } catch {
        return escapes;
      }
    });
}

/** Shorter texts, such as a page number, occur everywhere. */
const MINIMUM = 3;
/** This many consecutive words count as a quotation. */
const RUN = 3;
/** Long words, and numbers of this length, are telling on their own. */
const TELLING_WORD = 8;
const TELLING_NUMBER = 4;

const isTelling = (word: string) => word.length >= TELLING_WORD || (/\p{N}/u.test(word) && word.length >= TELLING_NUMBER);

export interface RemovedText {
  readonly isEmpty: boolean;
  /** True if a short text, such as a bookmark, gives part of a removed text away. Errs towards true. */
  isQuotedIn(text: string): boolean;
  /** True if a long text, such as a page, repeats a removed text in full. */
  isRepeatedIn(text: string): boolean;
}

export function removedText(texts: Iterable<string>): RemovedText {
  const phrases = new Map<string, string[]>();
  for (const text of texts) {
    const words = wordsOf(text);
    const compact = words.join("");
    if (compact.length >= MINIMUM) phrases.set(compact, words);
  }
  const telling = new Set<string>();
  const runs = new Set<string>();
  for (const words of phrases.values()) {
    words.filter(isTelling).forEach((word) => telling.add(word));
    for (let index = 0; index + RUN <= words.length; index += 1) runs.add(words.slice(index, index + RUN).join(" "));
  }
  const contains = (compact: string, words: readonly string[]) =>
    [...phrases].some(([phrase, phraseWords]) =>
      phrase.length > MINIMUM ? compact.includes(phrase) : phraseWords.length === 1 && words.includes(phrase));
  const isQuote = (text: string) => {
    const words = wordsOf(text);
    const compact = words.join("");
    if (compact.length < MINIMUM) return false;
    return (
      contains(compact, words) ||
      words.some((word) => telling.has(word)) ||
      words.some((_, index) => runs.has(words.slice(index, index + RUN).join(" "))) ||
      (compact.length > MINIMUM && [...phrases.keys()].some((phrase) => phrase.includes(compact)))
    );
  };
  return {
    isEmpty: phrases.size === 0,
    isRepeatedIn(text) {
      const words = wordsOf(text);
      return contains(words.join(""), words);
    },
    isQuotedIn(text) {
      const plain = unescapeText(text);
      return isQuote(text) || (plain !== text && isQuote(plain));
    },
  };
}
