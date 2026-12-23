/** Password rules of ISO 32000-2: SASLprep (RFC 4013), then UTF-8 of at most 127 bytes. No PDF engine. */

export const MAX_PASSWORD_BYTES = 127;

/** Why a new password cannot be used. */
export type PasswordProblem = "characters" | "direction" | "too-long";

export type PreparedPassword =
  | { readonly problem: PasswordProblem }
  | {
      /** What readers that follow the standard turn the typed text into. */
      readonly text: string;
      /**
       * True if the password holds letters beyond plain ASCII. Not every reader
       * prepares them the same way, and some keyboards store accents separately.
       */
      readonly risky: boolean;
    };

const OTHER_SPACES = /[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g;
const IGNORED = /[\u00ad\u1806\u200b\u2060\ufeff]|\u034f|[\u180b-\u180d]|\u200c|\u200d|[\ufe00-\ufe0f]/g;
/**
 * Control, private, unassigned and layout characters. The standard also
 * excludes what Unicode 3.2 did not define; leaving out everything beyond the
 * basic plane covers emoji and is slightly stricter for rare scripts.
 */
const PROHIBITED = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{Zl}\p{Zp}\u0340\u0341\u2ff0-\u2ffb\ufffc\ufffd\u{10000}-\u{10ffff}]/u;
const RIGHT_TO_LEFT = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
const LEFT_TO_RIGHT = /[^\P{L}\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;

const utf8 = (text: string) => new TextEncoder().encode(text);
const mapped = (text: string) => text.replace(OTHER_SPACES, " ").replace(IGNORED, "").normalize("NFKC");

/** Checks and normalises a password for a new file. An empty result counts as invalid characters. */
export function preparePassword(password: string): PreparedPassword {
  const text = mapped(password);
  if (!text || PROHIBITED.test(text)) return { problem: "characters" };
  if (RIGHT_TO_LEFT.test(text)) {
    const characters = [...text];
    const framed = RIGHT_TO_LEFT.test(characters[0]) && RIGHT_TO_LEFT.test(characters[characters.length - 1]);
    if (LEFT_TO_RIGHT.test(text) || !framed) return { problem: "direction" };
  }
  if (utf8(text).length > MAX_PASSWORD_BYTES) return { problem: "too-long" };
  return { text, risky: /[^\x20-\x7e]/.test(password) };
}

/** Characters of PDFDocEncoding outside Latin-1, by code. */
const PDF_DOC: ReadonlyMap<string, number> = new Map([
  ...[..."˘ˇˆ˙˝˛˚˜"].map((character, index) => [character, 0x18 + index] as const),
  ...[..."•†‡…—–ƒ⁄‹›−‰„“”‘’‚™ﬁﬂŁŒŠŸŽıłœšž"].map((character, index) => [character, 0x80 + index] as const),
  ["€", 0xa0],
]);

function pdfDocBytes(text: string): Uint8Array | undefined {
  const codes = [...text].map((character) => {
    const code = character.codePointAt(0) ?? 0;
    return PDF_DOC.get(character) ?? ((code < 0x80 || (code > 0xa0 && code < 0x100)) ? code : -1);
  });
  return codes.includes(-1) ? undefined : Uint8Array.from(codes);
}

/**
 * The byte forms in which other apps may have stored one typed password.
 * `revision` is /R of the file: 5 and 6 use UTF-8, older ones a single-byte
 * encoding, which some writers replaced with UTF-8.
 */
export function passwordForms(password: string, revision: number): Uint8Array[] {
  const texts = [password, password.normalize("NFC"), mapped(password)];
  const limit = revision >= 5 ? MAX_PASSWORD_BYTES : 32;
  const forms = [
    ...(revision >= 5 ? [mapped(password), ...texts].map(utf8) : [...texts.map(pdfDocBytes), ...texts.map(utf8)]),
  ].flatMap((form) => (form ? [form.subarray(0, limit)] : []));
  return forms.filter((form, index) => forms.findIndex((other) => other.join() === form.join()) === index);
}
