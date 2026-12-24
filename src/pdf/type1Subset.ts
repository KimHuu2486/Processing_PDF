import { concat, ensureFont, FontReader, latin1, latin1Bytes } from "./fontBytes";
import { STANDARD_ENCODING } from "./glyphNames";

const [EEXEC_KEY, OUTLINE_KEY] = [55665, 4330];
const NOTDEF = ".notdef";
/** Alignment and stem widths, which belong to the design as a whole. */
const HINTS = [
  "BlueValues", "OtherBlues", "FamilyBlues", "FamilyOtherBlues", "BlueScale", "BlueShift", "BlueFuzz", "StdHW", "StdVW", "StemSnapH", "StemSnapV",
  "ForceBold", "LanguageGroup", "ExpansionFactor",
];
/** Fixed by the format: the parts of flexible curves and of changing hints. */
const STANDARD_SUBRS = 4;
const RETURN = Uint8Array.of(11);
const MAX_STEPS = 2_000_000;

function decrypt(bytes: Uint8Array, start: number, skip: number): Uint8Array {
  const output = new Uint8Array(bytes.length);
  let key = start;
  bytes.forEach((byte, index) => {
    output[index] = byte ^ (key >> 8);
    key = ((byte + key) * 52845 + 22719) & 0xffff;
  });
  return output.subarray(skip);
}

function encrypt(bytes: Uint8Array, start: number, lead: number): Uint8Array {
  const plain = concat([new Uint8Array(lead), bytes]);
  let key = start;
  return plain.map((byte) => {
    const cipher = byte ^ (key >> 8);
    key = ((cipher + key) * 52845 + 22719) & 0xffff;
    return cipher;
  });
}

/** Some files keep the segments of the format for old PCs. */
function joinSegments(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== 0x80) return bytes;
  const parts: Uint8Array[] = [];
  const reader = new FontReader(bytes);
  for (let at = 0; reader.u8(at) === 0x80 && reader.u8(at + 1) !== 3; ) {
    const length = bytes[at + 2] | (bytes[at + 3] << 8) | (bytes[at + 4] << 16) | (bytes[at + 5] << 24);
    parts.push(reader.slice(at + 6, at + 6 + length));
    at += 6 + length;
  }
  return concat(parts);
}

export interface Type1File {
  readonly bytes: Uint8Array;
  /** Sizes of the three parts, for the PDF. */
  readonly lengths: readonly [number, number, number];
}

export class Type1Font {
  private readonly head: string;
  private readonly secret: string;
  private readonly glyphs = new Map<string, Uint8Array>();
  private readonly subrs: Uint8Array[] = [];

  constructor(file: Uint8Array) {
    const bytes = joinSegments(file);
    const text = latin1(bytes);
    const mark = text.indexOf("eexec");
    ensureFont(mark > 0, "not a Type 1 font");
    this.head = text.slice(0, mark).replace(/%[^\r\n]*/g, "");
    let start = mark + 5;
    while (/[ \t\r\n]/.test(text[start] ?? "")) start += 1;
    const isHex = /^[0-9a-fA-F]{8}/.test(text.slice(start, start + 8));
    const digits = isHex ? text.slice(start).replace(/[^0-9a-fA-F]/g, "") : "";
    const data = isHex ? Uint8Array.from({ length: digits.length >> 1 }, (_, index) => parseInt(digits.slice(2 * index, 2 * index + 2), 16)) : bytes.subarray(start);
    const plain = decrypt(data, EEXEC_KEY, 4);
    this.secret = latin1(plain);
    ensureFont(!/\/(WeightVector|BlendDesignMap)\b/.test(this.head), "font with several masters");

    const lead = Number(/\/lenIV\s+(-?\d+)/.exec(this.secret)?.[1] ?? 4);
    const outline = (from: number, length: number) => {
      const stored = plain.slice(from, from + length);
      ensureFont(stored.length === length, "font data ends early");
      return lead < 0 ? stored : decrypt(stored, OUTLINE_KEY, lead);
    };
    const glyphsAt = this.secret.search(/\/CharStrings\s/);
    ensureFont(glyphsAt >= 0, "font without outlines");
    const subrsAt = this.secret.search(/\/Subrs\s/);
    if (subrsAt >= 0) {
      ensureFont(subrsAt < glyphsAt, "unusual order");
      const pattern = /\s*dup\s+(\d+)\s+(\d+)\s+(?:RD|-\||\S+) /y;
      pattern.lastIndex = subrsAt + this.secret.slice(subrsAt).search(/\bdup\s/);
      for (let match = pattern.exec(this.secret); match; match = pattern.exec(this.secret)) {
        const [index, length] = [Number(match[1]), Number(match[2])];
        ensureFont(index < 65536, "too many subroutines");
        this.subrs[index] = outline(pattern.lastIndex, length);
        // "NP", "|" or "noaccess put".
        const next = /\s*(?:noaccess\s+put|readonly\s+put|put|NP|\||\S+)/y;
        next.lastIndex = pattern.lastIndex + length;
        next.exec(this.secret);
        pattern.lastIndex = next.lastIndex;
      }
    }
    const pattern = /[^/]*?\/(\S*)\s+(\d+)\s+(?:RD|-\||\S+) /y;
    pattern.lastIndex = glyphsAt + "/CharStrings".length;
    for (let match = pattern.exec(this.secret); match; match = pattern.exec(this.secret)) {
      if (/\bend\b/.test(match[0].slice(0, match[0].indexOf("/"))) && this.glyphs.size > 0) break;
      const length = Number(match[2]);
      if (!this.glyphs.has(match[1])) this.glyphs.set(match[1], outline(pattern.lastIndex, length));
      pattern.lastIndex += length;
    }
    ensureFont(this.glyphs.has(NOTDEF), "font without .notdef");
  }

  has(name: string): boolean {
    return this.glyphs.has(name);
  }

  builtInEncoding(): Map<number, string> {
    const codes = new Map<number, string>();
    if (/\/Encoding\s+StandardEncoding\b/.test(this.head)) {
      STANDARD_ENCODING.forEach((name, code) => codes.set(code, name));
      return codes;
    }
    const start = this.head.search(/\/Encoding\b/);
    ensureFont(start >= 0, "font without an encoding");
    for (const [, code, name] of this.head.slice(start).matchAll(/\bdup\s+(\d+)\s*\/(\S+)\s+put\b/g)) codes.set(Number(code), name);
    return codes;
  }

  /** A font with the named glyphs. `names` maps the names of this font to new ones. */
  subset(names: ReadonlyMap<string, string>): Type1File {
    const chosen = new Map([[NOTDEF, NOTDEF], ...names]);
    const used = new Set<number>();
    for (const name of chosen.keys()) {
      const outline = this.glyphs.get(name);
      ensureFont(outline !== undefined, "missing glyph");
      for (const code of this.trace(outline, used)) {
        const part = STANDARD_ENCODING[code];
        ensureFont(part !== undefined && this.glyphs.has(part) && (chosen.get(part) ?? part) === part, "composed glyph without its parts");
        chosen.set(part, part);
      }
    }
    ensureFont(new Set(chosen.values()).size === chosen.size, "two glyphs of one name");

    const value = (text: string, key: string, form: RegExp) => new RegExp(`/${key}\\s*(${form.source})`).exec(text)?.[1];
    const numbers = /[[{][-+.\deE\s]*[\]}]/;
    const matrix = value(this.head, "FontMatrix", numbers) ?? "[0.001 0 0 0.001 0 0]";
    const box = value(this.head, "FontBBox", numbers) ?? "{0 0 0 0}";
    const paint = value(this.head, "PaintType", /\d/) ?? "0";
    const stroke = value(this.head, "StrokeWidth", /[\d.]+/);
    const head = latin1Bytes(
      `%!PS-AdobeFont-1.0: Font 001.000\n12 dict begin\n/FontInfo 2 dict dup begin\n/version (001.000) readonly def\nend readonly def\n` +
      `/FontName /Font def\n/PaintType ${paint} def\n${stroke ? `/StrokeWidth ${stroke} def\n` : ""}/FontType 1 def\n/FontMatrix ${matrix} readonly def\n` +
      `/Encoding StandardEncoding def\n/FontBBox ${box} readonly def\ncurrentdict end\ncurrentfile eexec\n`,
    );
    const hints = HINTS.flatMap((key) => {
      const found = value(this.secret, key, /[[{][-+.\deE\s]*[\]}]|true|false|[-+.\deE]+/);
      return found === undefined ? [] : [`/${key} ${found} def\n`];
    });
    const parts: Uint8Array[] = [];
    const write = (text: string) => parts.push(latin1Bytes(text));
    const writeOutline = (start: string, bytes: Uint8Array, end: string) => {
      const data = encrypt(bytes, OUTLINE_KEY, 4);
      write(`${start} ${data.length} RD `);
      parts.push(data);
      write(` ${end}\n`);
    };
    write(
      "dup /Private 20 dict dup begin\n/RD {string currentfile exch readstring pop} executeonly def\n/ND {noaccess def} executeonly def\n" +
      `/NP {noaccess put} executeonly def\n${hints.join("")}/MinFeature {16 16} def\n/password 5839 def\n`,
    );
    if (used.size > 0) {
      write(`/Subrs ${this.subrs.length} array\n`);
      Array.from(this.subrs, (subr, index) =>
        writeOutline(`dup ${index}`, subr && (index < STANDARD_SUBRS || used.has(index)) ? subr : RETURN, "NP"));
      write("ND\n");
    }
    write(`2 index /CharStrings ${chosen.size} dict dup begin\n`);
    for (const [name, renamed] of chosen) writeOutline(`/${renamed}`, this.glyphs.get(name) as Uint8Array, "ND");
    write("end\nend\nreadonly put\nnoaccess put\ndup /FontName get exch definefont pop\nmark currentfile closefile\n");
    const secret = encrypt(concat(parts), EEXEC_KEY, 4);
    const tail = latin1Bytes(`${`${"0".repeat(64)}\n`.repeat(8)}cleartomark\n`);
    return { bytes: concat([head, secret, tail]), lengths: [head.length, secret.length, tail.length] };
  }

  /** Follows an outline to the subroutines it needs. Returns the codes of the letters it is composed of. */
  private trace(glyph: Uint8Array, used: Set<number>): number[] {
    let stack: number[] = [];
    /** What a PostScript program would hand back. */
    let results: number[] = [];
    let composed: number[] = [];
    let steps = 0;
    const run = (bytes: Uint8Array, depth: number): boolean => {
      ensureFont(depth <= 12, "subroutines nested too deeply");
      const reader = new FontReader(bytes);
      for (let at = 0; at < bytes.length; ) {
        ensureFont((steps += 1) < MAX_STEPS, "outline too long");
        const byte = bytes[at];
        at += 1;
        if (byte >= 32) {
          if (byte <= 246) stack.push(byte - 139);
          else if (byte === 255) {
            stack.push(reader.u32(at) | 0);
            at += 4;
          } else {
            stack.push(byte <= 250 ? (byte - 247) * 256 + reader.u8(at) + 108 : -(byte - 251) * 256 - reader.u8(at) - 108);
            at += 1;
          }
        } else if (byte === 10) {
          const index = stack.pop() ?? NaN;
          const subr = this.subrs[index];
          ensureFont(subr !== undefined, "missing subroutine");
          used.add(index);
          if (run(subr, depth + 1)) return true;
        } else if (byte === 11) return false;
        else if (byte === 14) return true;
        else if (byte === 12) {
          const second = reader.u8(at);
          at += 1;
          if (second === 6) {
            composed = stack.slice(-2);
            return true;
          }
          if (second === 12) {
            const [a, b] = stack.splice(-2);
            stack.push(a / b);
          } else if (second === 16) {
            const program = stack.pop();
            const count = stack.pop() ?? 0;
            ensureFont(program !== undefined && program <= 3 && count >= 0, "unknown outline program");
            results = count > 0 ? stack.splice(-count) : [];
            // The end of a flexible curve hands back only where it ends.
            if (program === 0) results = results.slice(-2);
          } else if (second === 17) stack.push(results.pop() ?? NaN);
          else {
            ensureFont([0, 1, 2, 7, 33].includes(second), "invalid outline");
            stack = [];
          }
        } else {
          ensureFont([1, 3, 4, 5, 6, 7, 8, 9, 13, 21, 22, 30, 31].includes(byte), "invalid outline");
          stack = [];
        }
      }
      return false;
    };
    run(glyph, 0);
    return composed;
  }
}
