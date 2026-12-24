import { ensureFont, latin1 } from "./fontBytes";

interface Range {
  readonly from: number;
  readonly to: number;
  /** Text of the first code as UTF-16 units, or one entry per code. */
  readonly text?: readonly number[] | readonly (readonly number[])[];
  readonly cid?: number;
}

const HEX = /<([0-9a-fA-F\s]*)>/g;
const bytesOf = (hex: string) => hex.replace(/\s+/g, "");
const unitsOf = (hex: string): number[] => {
  const digits = bytesOf(hex);
  // Some writers use a single byte for plain letters.
  if (digits.length <= 2) return digits ? [parseInt(digits, 16)] : [];
  return (digits.match(/.{1,4}/g) ?? []).map((unit) => parseInt(unit.padEnd(4, "0"), 16));
};

/** A table from character codes to texts or to CIDs. */
export class CharacterMap {
  readonly isVertical: boolean;
  private readonly singles = new Map<number, Range>();
  private readonly ranges: Range[] = [];
  private readonly spaces: { size: number; from: number; to: number }[] = [];

  constructor(bytes: Uint8Array) {
    const text = latin1(bytes).replace(/%[^\r\n]*/g, "");
    ensureFont(!/\busecmap\b/.test(text), "character map that needs another");
    this.isVertical = /\/WMode\s+1\b/.test(text);
    const sections = (name: string) => [...text.matchAll(new RegExp(`begin${name}\\b([\\s\\S]*?)end${name}\\b`, "g"))].map(([, body]) => body);
    for (const body of sections("codespacerange")) {
      const values = [...body.matchAll(HEX)].map(([, hex]) => bytesOf(hex));
      for (let index = 0; index + 1 < values.length; index += 2) {
        this.spaces.push({ size: values[index].length / 2, from: parseInt(values[index], 16), to: parseInt(values[index + 1], 16) });
      }
    }
    for (const body of sections("bfchar")) {
      for (const [, code, target] of body.matchAll(/<([0-9a-fA-F\s]*)>\s*(?:<([0-9a-fA-F\s]*)>|\/\S+)/g)) {
        if (target !== undefined) this.add({ from: parseInt(bytesOf(code), 16), to: parseInt(bytesOf(code), 16), text: unitsOf(target) });
      }
    }
    for (const body of sections("bfrange")) {
      for (const [, from, to, single, list] of body.matchAll(/<([0-9a-fA-F\s]*)>\s*<([0-9a-fA-F\s]*)>\s*(?:<([0-9a-fA-F\s]*)>|\[([^\]]*)\])/g)) {
        this.add({
          from: parseInt(bytesOf(from), 16), to: parseInt(bytesOf(to), 16),
          text: single !== undefined ? unitsOf(single) : [...list.matchAll(HEX)].map(([, hex]) => unitsOf(hex)),
        });
      }
    }
    for (const body of sections("cidchar")) {
      for (const [, code, cid] of body.matchAll(/<([0-9a-fA-F\s]*)>\s*(\d+)/g)) {
        this.add({ from: parseInt(bytesOf(code), 16), to: parseInt(bytesOf(code), 16), cid: Number(cid) });
      }
    }
    for (const body of sections("cidrange")) {
      for (const [, from, to, cid] of body.matchAll(/<([0-9a-fA-F\s]*)>\s*<([0-9a-fA-F\s]*)>\s*(\d+)/g)) {
        this.add({ from: parseInt(bytesOf(from), 16), to: parseInt(bytesOf(to), 16), cid: Number(cid) });
      }
    }
  }

  private add(range: Range): void {
    if (range.from === range.to) this.singles.set(range.from, range);
    else this.ranges.push(range);
  }

  private find(code: number): Range | undefined {
    return this.singles.get(code) ?? this.ranges.find(({ from, to }) => code >= from && code <= to);
  }

  /** Every code with an entry of its own, or undefined if there are ranges. */
  codes(): number[] | undefined {
    return this.ranges.length > 0 ? undefined : [...this.singles.keys()];
  }

  /** The text of a code, or undefined. */
  textOf(code: number): string | undefined {
    const range = this.find(code);
    if (!range?.text) return undefined;
    const offset = code - range.from;
    const isList = Array.isArray(range.text[0]);
    const units = isList ? (range.text as number[][])[offset] : [...(range.text as number[])];
    if (!units || units.length === 0) return undefined;
    if (!isList) units[units.length - 1] += offset;
    return String.fromCharCode(...units);
  }

  cidOf(code: number): number {
    const range = this.find(code);
    return range?.cid === undefined ? 0 : range.cid + code - range.from;
  }

  /** Splits a string into codes of the sizes that the table declares. */
  split(bytes: Uint8Array): number[] {
    ensureFont(this.spaces.length > 0 && this.spaces.every(({ size }) => size >= 1 && size <= 4), "character map without code sizes");
    const codes: number[] = [];
    for (let at = 0; at < bytes.length; ) {
      const space = this.spaces.find(({ size, from, to }) => {
        if (at + size > bytes.length) return false;
        for (let index = 0; index < size; index += 1) {
          const shift = 2 ** (8 * (size - 1 - index));
          const byte = bytes[at + index];
          if (byte < (Math.floor(from / shift) & 255) || byte > (Math.floor(to / shift) & 255)) return false;
        }
        return true;
      });
      ensureFont(space !== undefined, "string that does not fit its character map");
      codes.push(bytes.subarray(at, at + space.size).reduce((value, byte) => value * 256 + byte, 0));
      at += space.size;
    }
    return codes;
  }
}

/** A table from codes to texts, for copying and searching. */
export function writeUnicodeMap(texts: ReadonlyMap<number, string>, codeSize: 1 | 2): string {
  const hex = (code: number, digits: number) => code.toString(16).toUpperCase().padStart(digits, "0");
  const lines = [...texts].sort(([a], [b]) => a - b).map(([code, text]) =>
    `<${hex(code, 2 * codeSize)}> <${Array.from({ length: text.length }, (_, index) => hex(text.charCodeAt(index), 4)).join("")}>`);
  const blocks: string[] = [];
  for (let index = 0; index < lines.length; index += 100) {
    const block = lines.slice(index, index + 100);
    blocks.push(`${block.length} beginbfchar\n${block.join("\n")}\nendbfchar\n`);
  }
  return (
    "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n" +
    "/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n" +
    `<${"00".repeat(codeSize)}> <${"FF".repeat(codeSize)}>\nendcodespacerange\n${blocks.join("")}endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n`
  );
}
