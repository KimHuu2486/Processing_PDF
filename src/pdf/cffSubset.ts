import { concat, ensureFont, FontReader, latin1, latin1Bytes, u16, u32 } from "./fontBytes";
import { CFF_STRINGS, STANDARD_ENCODING } from "./glyphNames";

/** Entries of a dictionary. Two-byte operators are 1200 and up. */
type Dict = Map<number, { readonly values: number[]; readonly raw: Uint8Array }>;

const OP = {
  charset: 15, encoding: 16, charStrings: 17, private: 18, subrs: 19,
  charstringType: 1206, fontMatrix: 1207, ros: 1230, cidCount: 1234, fdArray: 1236, fdSelect: 1237,
} as const;
/** Entries that describe the design. Names, notices and numbers of the font are left out. */
const TOP_KEPT = [5, 1201, 1202, 1203, 1204, 1205, 1207, 1208];
const MAX_STEPS = 2_000_000;
/** A subroutine that does nothing. */
const EMPTY_SUBR = Uint8Array.of(11);

function readIndex(reader: FontReader, start: number): { items: Uint8Array[]; end: number } {
  const count = reader.u16(start);
  if (count === 0) return { items: [], end: start + 2 };
  const size = reader.u8(start + 2);
  ensureFont(size >= 1 && size <= 4, "invalid index");
  const offset = (index: number) => {
    let value = 0;
    for (let byte = 0; byte < size; byte += 1) value = value * 256 + reader.u8(start + 3 + index * size + byte);
    return value;
  };
  const base = start + 2 + (count + 1) * size;
  const items = Array.from({ length: count }, (_, index) => reader.slice(base + offset(index), base + offset(index + 1)));
  return { items, end: base + offset(count) };
}

function writeIndex(items: readonly Uint8Array[]): Uint8Array {
  if (items.length === 0) return Uint8Array.of(0, 0);
  let offset = 1;
  const offsets = [offset, ...items.map((item) => (offset += item.length))];
  return concat([u16(items.length), [4], ...offsets.map(u32), ...items]);
}

function readDict(bytes: Uint8Array): Dict {
  const reader = new FontReader(bytes);
  const dict: Dict = new Map();
  let values: number[] = [];
  let start = 0;
  for (let at = 0; at < bytes.length; ) {
    const byte = bytes[at];
    if (byte <= 21) {
      const operator = byte === 12 ? 1200 + reader.u8(at + 1) : byte;
      dict.set(operator, { values, raw: bytes.subarray(start, at) });
      at += byte === 12 ? 2 : 1;
      start = at;
      values = [];
    } else if (byte === 28) {
      values.push(reader.i16(at + 1));
      at += 3;
    } else if (byte === 29) {
      values.push(reader.u32(at + 1) | 0);
      at += 5;
    } else if (byte === 30) {
      // A real number: digits of four bits. Its value is never needed, only its bytes.
      do at += 1;
      while ((reader.u8(at) & 15) !== 15 && reader.u8(at) >> 4 !== 15);
      at += 1;
      values.push(NaN);
    } else {
      ensureFont(byte >= 32 && byte <= 254, "invalid number");
      values.push(byte <= 246 ? byte - 139 : byte <= 250 ? (byte - 247) * 256 + reader.u8(at + 1) + 108 : -(byte - 251) * 256 - reader.u8(at + 1) - 108);
      at += byte <= 246 ? 1 : 2;
    }
  }
  return dict;
}

/** Always five bytes, so that offsets do not change the size. */
const integer = (value: number) => [29, ...u32(value)];
const operator = (value: number) => (value >= 1200 ? [12, value - 1200] : [value]);
const entry = (op: number, ...values: number[]) => [...values.flatMap(integer), ...operator(op)];
const kept = (dict: Dict, keys: Iterable<number>): number[] =>
  [...keys].flatMap((key) => {
    const found = dict.get(key);
    return found ? [...found.raw, ...operator(key)] : [];
  });

const biasOf = (count: number) => (count < 1240 ? 107 : count < 33900 ? 1131 : 32768);

interface FontPart {
  readonly dict: Dict;
  readonly private: Dict;
  readonly subrs: Uint8Array[];
}

/** One glyph set: a font in the Compact Font Format. */
export class CffFont {
  readonly glyphCount: number;
  /** True if glyphs have numbers (CIDs) instead of names. */
  readonly isCid: boolean;
  /** Name number or CID of each glyph. */
  private readonly charset: number[];
  private readonly reader: FontReader;
  private readonly top: Dict;
  private readonly strings: Uint8Array[];
  private readonly globals: Uint8Array[];
  private readonly glyphs: Uint8Array[];
  private readonly parts: FontPart[];
  private readonly partOf: (glyph: number) => number;

  constructor(bytes: Uint8Array) {
    const reader = new FontReader(bytes);
    this.reader = reader;
    ensureFont(reader.u8(0) === 1, "not a CFF font");
    const names = readIndex(reader, reader.u8(2));
    const tops = readIndex(reader, names.end);
    ensureFont(tops.items.length === 1, "several fonts in one file");
    this.top = readDict(tops.items[0]);
    const strings = readIndex(reader, tops.end);
    this.strings = strings.items;
    this.globals = readIndex(reader, strings.end).items;
    ensureFont((this.number(OP.charstringType) ?? 2) === 2, "old outlines");
    const charStrings = this.number(OP.charStrings);
    ensureFont(charStrings !== undefined, "font without outlines");
    this.glyphs = readIndex(reader, charStrings).items;
    this.glyphCount = this.glyphs.length;
    this.isCid = this.top.has(OP.ros);
    this.charset = this.readCharset();
    if (this.isCid) {
      this.parts = readIndex(reader, this.number(OP.fdArray) ?? 0).items.map((item) => this.readPart(readDict(item)));
      this.partOf = this.readSelection();
    } else {
      this.parts = [this.readPart(this.top)];
      this.partOf = () => 0;
    }
  }

  private number(op: number): number | undefined {
    return this.top.get(op)?.values[0];
  }

  private readPart(dict: Dict): FontPart {
    const [size, offset] = dict.get(OP.private)?.values ?? [0, 0];
    const own = readDict(this.reader.slice(offset, offset + size));
    const subrs = own.get(OP.subrs)?.values[0];
    return { dict, private: own, subrs: subrs ? readIndex(this.reader, offset + subrs).items : [] };
  }

  private readCharset(): number[] {
    const start = this.number(OP.charset) ?? 0;
    const charset = [0];
    if (start <= 2) {
      ensureFont(start === 0 && !this.isCid, "expert character set");
      return Array.from({ length: this.glyphCount }, (_, glyph) => glyph);
    }
    const format = this.reader.u8(start);
    ensureFont(format <= 2, "invalid character set");
    for (let at = start + 1; charset.length < this.glyphCount; ) {
      const first = this.reader.u16(at);
      const left = format === 0 ? 0 : format === 1 ? this.reader.u8(at + 2) : this.reader.u16(at + 2);
      at += 2 + format;
      for (let index = 0; index <= left && charset.length < this.glyphCount; index += 1) charset.push(first + index);
    }
    return charset;
  }

  private readSelection(): (glyph: number) => number {
    const start = this.number(OP.fdSelect);
    ensureFont(start !== undefined, "font without parts");
    if (this.reader.u8(start) === 0) return (glyph) => this.reader.u8(start + 1 + glyph);
    ensureFont(this.reader.u8(start) === 3, "invalid list of parts");
    const count = this.reader.u16(start + 1);
    return (glyph) => {
      for (let range = 0; range < count; range += 1) {
        const at = start + 3 + 3 * range;
        if (glyph >= this.reader.u16(at) && glyph < this.reader.u16(at + 3)) return this.reader.u8(at + 2);
      }
      throw new RangeError("glyph without a part");
    };
  }

  private nameOf(glyph: number): string {
    const id = this.charset[glyph];
    const text = id < CFF_STRINGS.length ? CFF_STRINGS[id] : this.strings[id - CFF_STRINGS.length] && latin1(this.strings[id - CFF_STRINGS.length]);
    ensureFont(text !== undefined, "glyph without a name");
    return text;
  }

  glyphNames(): Map<string, number> {
    ensureFont(!this.isCid, "glyphs without names");
    const names = new Map<string, number>();
    for (let glyph = 0; glyph < this.glyphCount; glyph += 1) if (!names.has(this.nameOf(glyph))) names.set(this.nameOf(glyph), glyph);
    return names;
  }

  /** The glyph of a CID. Fonts with names count their glyphs instead. */
  glyphOfCid(cid: number): number {
    return this.isCid ? Math.max(0, this.charset.indexOf(cid)) : cid;
  }

  /** The glyph names that codes have if the PDF does not say otherwise. */
  builtInEncoding(): Map<number, string> {
    const start = this.number(OP.encoding) ?? 0;
    const codes = new Map<number, string>();
    if (start === 0) {
      STANDARD_ENCODING.forEach((name, code) => codes.set(code, name));
      return codes;
    }
    ensureFont(start !== 1, "expert encoding");
    const format = this.reader.u8(start);
    const count = this.reader.u8(start + 1);
    let at = start + 2;
    let glyph = 1;
    for (let index = 0; index < count; index += 1) {
      const code = this.reader.u8(at);
      const left = (format & 127) === 1 ? this.reader.u8(at + 1) : 0;
      at += (format & 127) === 1 ? 2 : 1;
      for (let more = 0; more <= left; more += 1, glyph += 1) if (glyph < this.glyphCount) codes.set(code + more, this.nameOf(glyph));
    }
    if (format & 128) {
      for (let index = 0; index < this.reader.u8(at); index += 1) {
        const id = this.reader.u16(at + 2 + 3 * index);
        const text = CFF_STRINGS[id] ?? latin1(this.strings[id - CFF_STRINGS.length] ?? new Uint8Array());
        codes.set(this.reader.u8(at + 1 + 3 * index), text);
      }
    }
    return codes;
  }

  /**
   * A font with the given glyphs in the given order, the first of which must be
   * 0. They get names, or numbers for a font that is used through CIDs.
   */
  subset(glyphs: readonly number[], labels: { readonly names: readonly string[] } | { readonly cids: readonly number[] }): Uint8Array {
    ensureFont(glyphs[0] === 0 && glyphs.length < 0xffff, "missing first glyph");
    const order = glyphs.map((glyph) => (glyph < this.glyphCount ? glyph : 0));
    const names = "names" in labels ? [...labels.names] : [];
    const usedGlobals = new Set<number>();
    const usedLocals = this.parts.map(() => new Set<number>());
    for (let index = 0; index < order.length; index += 1) {
      const part = this.partOf(order[index]);
      ensureFont(part < this.parts.length, "glyph without a part");
      for (const code of traceOutline(this.glyphs[order[index]], this.globals, this.parts[part].subrs, usedGlobals, usedLocals[part])) {
        // An accented letter made of two others, which must stay under their own names.
        const name = STANDARD_ENCODING[code];
        const glyph = "names" in labels ? this.glyphNames().get(name) : undefined;
        ensureFont(glyph !== undefined, "composed glyph without its parts");
        if (names.includes(name)) ensureFont(order[names.indexOf(name)] === glyph, "two glyphs of one name");
        else {
          order.push(glyph);
          names.push(name);
        }
      }
    }

    const strings: Uint8Array[] = [];
    const stringId = (text: string) => {
      const known = CFF_STRINGS.indexOf(text);
      return known >= 0 ? known : CFF_STRINGS.length + strings.push(latin1Bytes(text)) - 1;
    };
    const isCid = "cids" in labels;
    const ids = isCid ? labels.cids : names.map((name, index) => (index === 0 ? 0 : stringId(name)));
    const ros = isCid ? [stringId("Adobe"), stringId("Identity"), 0] : [];
    const partList = [...new Set(order.map((glyph) => this.partOf(glyph)))];
    const reduce = (subrs: readonly Uint8Array[], used: ReadonlySet<number>) =>
      used.size === 0 ? [] : subrs.map((subr, index) => (used.has(index) ? subr : EMPTY_SUBR));

    const charset = concat([[0], ...ids.slice(1).map(u16)]);
    const selection = isCid ? concat([[0], order.map((glyph) => partList.indexOf(this.partOf(glyph)))]) : new Uint8Array();
    const charStrings = writeIndex(order.map((glyph) => this.glyphs[glyph]));
    const privates = partList.map((index) => {
      const part = this.parts[index];
      const own = kept(part.private, [...part.private.keys()].filter((key) => key !== OP.subrs));
      const subrs = reduce(part.subrs, usedLocals[index]);
      const dict = subrs.length > 0 ? [...own, ...entry(OP.subrs, own.length + 6)] : own;
      return { size: dict.length, bytes: concat([dict, subrs.length > 0 ? writeIndex(subrs) : []]) };
    });
    const nameIndex = writeIndex([latin1Bytes("Font")]);
    const stringIndex = writeIndex(strings);
    const globals = writeIndex(reduce(this.globals, usedGlobals));

    const build = (at: { charset: number; selection: number; charStrings: number; parts: number; privates: number }) => {
      let start = at.privates;
      const places = privates.map(({ size, bytes }) => {
        const place = [size, start];
        start += bytes.length;
        return place;
      });
      const top = isCid
        ? [
            ...entry(OP.ros, ...ros), ...kept(this.top, TOP_KEPT), ...entry(OP.cidCount, Math.max(...ids) + 1),
            ...entry(OP.charset, at.charset), ...entry(OP.charStrings, at.charStrings), ...entry(OP.fdArray, at.parts), ...entry(OP.fdSelect, at.selection),
          ]
        : [...kept(this.top, TOP_KEPT), ...entry(OP.charset, at.charset), ...entry(OP.charStrings, at.charStrings), ...entry(OP.private, ...places[0])];
      const parts = isCid
        ? writeIndex(partList.map((index, position) =>
            Uint8Array.from([...(this.isCid ? kept(this.parts[index].dict, [OP.fontMatrix]) : []), ...entry(OP.private, ...places[position])])))
        : new Uint8Array();
      return { front: concat([[1, 0, 4, 4], nameIndex, writeIndex([Uint8Array.from(top)]), stringIndex, globals]), parts };
    };
    const draft = build({ charset: 0, selection: 0, charStrings: 0, parts: 0, privates: 0 });
    const atCharset = draft.front.length;
    const atSelection = atCharset + charset.length;
    const atCharStrings = atSelection + selection.length;
    const atParts = atCharStrings + charStrings.length;
    const { front, parts } = build({
      charset: atCharset, selection: atSelection, charStrings: atCharStrings, parts: atParts, privates: atParts + draft.parts.length,
    });
    return concat([front, charset, selection, charStrings, parts, ...privates.map(({ bytes }) => bytes)]);
  }
}

/** Follows an outline to the subroutines it needs. Returns the codes of the letters it is composed of. */
function traceOutline(
  glyph: Uint8Array,
  globals: readonly Uint8Array[],
  locals: readonly Uint8Array[],
  usedGlobals: Set<number>,
  usedLocals: Set<number>,
): number[] {
  let stack: number[] = [];
  let stems = 0;
  let steps = 0;
  let composed: number[] = [];
  /** Returns true at the end of the glyph. */
  const run = (bytes: Uint8Array, depth: number): boolean => {
    ensureFont(depth <= 12, "subroutines nested too deeply");
    const reader = new FontReader(bytes);
    for (let at = 0; at < bytes.length; ) {
      ensureFont((steps += 1) < MAX_STEPS, "outline too long");
      const byte = bytes[at];
      at += 1;
      if (byte === 28) {
        stack.push(reader.i16(at));
        at += 2;
      } else if (byte >= 32) {
        if (byte <= 246) stack.push(byte - 139);
        else if (byte === 255) {
          stack.push((reader.u32(at) | 0) / 65536);
          at += 4;
        } else {
          stack.push(byte <= 250 ? (byte - 247) * 256 + reader.u8(at) + 108 : -(byte - 251) * 256 - reader.u8(at) - 108);
          at += 1;
        }
      } else if (byte === 10 || byte === 29) {
        const [list, used] = byte === 10 ? [locals, usedLocals] : [globals, usedGlobals];
        const index = (stack.pop() ?? NaN) + biasOf(list.length);
        const subr = list[index];
        ensureFont(subr !== undefined, "missing subroutine");
        used.add(index);
        if (run(subr, depth + 1)) return true;
      } else if (byte === 11) return false;
      else if (byte === 14) {
        if (stack.length >= 4) composed = stack.slice(-2);
        return true;
      } else if ([1, 3, 18, 23, 19, 20].includes(byte)) {
        stems += stack.length >> 1;
        stack = [];
        if (byte === 19 || byte === 20) at += (stems + 7) >> 3;
      } else if (byte === 12) {
        const second = reader.u8(at);
        at += 1;
        ensureFont(second === 0 || (second >= 34 && second <= 37), "outline with arithmetic");
        stack = [];
      } else {
        ensureFont([4, 5, 6, 7, 8, 21, 22, 24, 25, 26, 27, 30, 31].includes(byte), "invalid outline");
        stack = [];
      }
    }
    return false;
  };
  run(glyph, 0);
  return composed;
}
