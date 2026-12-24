/** Finds places that repeat a removed text. Free of PDF engines. */

const splitWords = (text: string) => text.normalize("NFKC").split(/[^\p{L}\p{N}\p{Co}]+/u).filter(Boolean);
const wordsOf = (text: string) => splitWords(text).map((word) => word.toLowerCase());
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

/** A short text such as a title is compared more closely than a page. */
const SHORT_TEXT = 12;
/** Two words of this length together, such as a full name, are telling in a short text. */
const TELLING_PAIR = 6;
/** Single words of this length are looked for in stored data that is not text. */
const STORED_WORD = 6;

/** Names and numbers. */
const isProper = (word: string) => /^\p{Lu}|\p{N}/u.test(word);
const isTelling = (word: string) => word.length >= TELLING_WORD || (/\p{N}/u.test(word) && word.length >= TELLING_NUMBER);

export interface RemovedText {
  readonly isEmpty: boolean;
  /** True if a short text, such as a bookmark, gives part of a removed text away. Errs towards true. */
  isQuotedIn(text: string): boolean;
  /** True if a long text, such as a page, repeats a removed text in full. */
  isRepeatedIn(text: string): boolean;
  /** Like `isQuotedIn`, but also finds a name out of a longer removed text, and very short ones. For titles and notes. */
  isMentionedIn(text: string): boolean;
  /** True if a title shares a name or number with a removed text, which may be a coincidence. */
  isSimilarTo(text: string): boolean;
  /** True if the name of a resource or tag holds a removed text. Ordinary names do not count. */
  isNamedIn(name: string): boolean;
  /** True if data in an unknown form holds a removed text. */
  isStoredIn(bytes: Uint8Array): boolean;
  /** True if a removed text is so short that a search for it would find it everywhere. */
  readonly hasShort: boolean;
}

/** One character per byte. */
function decodeBytes(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let index = 0; index < bytes.length; index += 8192) parts.push(String.fromCharCode(...bytes.subarray(index, index + 8192)));
  return parts.join("");
}

const COLOR_PROFILE = "acsp";
/** Tags and color spaces that ordinary documents use. */
const COMMON_NAMES = new Set((
  "artifact document part article section sect division blockquote caption index paragraph heading table figure formula form reference bibentry code link " +
  "annot span quote note title standard normal header footer background pagination layout watermark devicegray devicergb devicecmyk pattern"
).split(" "));

export function removedText(texts: Iterable<string>): RemovedText {
  const phrases = new Map<string, string[]>();
  const shorts = new Set<string>();
  const pairs = new Set<string>();
  const proper = new Set<string>();
  const stored = new Set<string>();
  for (const text of texts) {
    const original = splitWords(text);
    const words = original.map((word) => word.toLowerCase());
    const compact = words.join("");
    if (compact.length < MINIMUM) {
      if (compact) shorts.add(compact);
      continue;
    }
    phrases.set(compact, words);
    words.forEach((word, index) => {
      const next = words[index + 1];
      if (next && (word.length + next.length >= TELLING_PAIR || (isProper(original[index]) && isProper(original[index + 1])))) pairs.add(`${word} ${next}`);
      // The first word of a line has a capital anyway.
      if ((index > 0 || /\p{N}/u.test(word)) && word.length > 1 && isProper(original[index])) proper.add(word);
    });
    const plain = text.normalize("NFC").trim();
    if (words.length > 1 || compact.length >= STORED_WORD) for (const form of [plain, plain.toLowerCase(), plain.toUpperCase()]) stored.add(form);
  }
  const needles = [...stored].flatMap((text) => {
    const units = Array.from({ length: text.length }, (_, index) => text.charCodeAt(index));
    const bytes = (values: Iterable<number>) => Array.from(values, (value) => String.fromCharCode(value)).join("");
    return [
      bytes(new TextEncoder().encode(text)), bytes(units.flatMap((unit) => [unit >> 8, unit & 255])), bytes(units.flatMap((unit) => [unit & 255, unit >> 8])),
      ...(units.every((unit) => unit < 256) ? [bytes(units)] : []),
    ];
  });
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
  const isQuotedIn = (text: string) => {
    const plain = unescapeText(text);
    return isQuote(text) || (plain !== text && isQuote(plain));
  };
  return {
    isEmpty: phrases.size === 0,
    hasShort: shorts.size > 0,
    isMentionedIn(text) {
      if (isQuotedIn(text)) return true;
      const words = wordsOf(unescapeText(text));
      return words.length <= SHORT_TEXT && words.some((word, index) => (word.length > 1 && shorts.has(word)) || pairs.has(`${word} ${words[index + 1]}`));
    },
    isSimilarTo: (text) => wordsOf(unescapeText(text)).some((word) => proper.has(word) || shorts.has(word)),
    isNamedIn(text) {
      const words = wordsOf(text);
      const compact = words.join("");
      return !COMMON_NAMES.has(compact.replace(/\d+$/, "")) && (contains(compact, words) || words.some((word) => telling.has(word)));
    },
    isStoredIn(bytes) {
      const text = decodeBytes(bytes);
      const isProfile = text.slice(36, 40) === COLOR_PROFILE;
      return needles.some((needle) => (!isProfile || needle.includes(" ")) && text.includes(needle));
    },
    isRepeatedIn(text) {
      const words = wordsOf(text);
      return contains(words.join(""), words);
    },
    isQuotedIn,
  };
}
