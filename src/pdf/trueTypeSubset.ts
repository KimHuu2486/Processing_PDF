import { concat, ensureFont, FontReader, latin1, latin1Bytes, u16, u32 } from "./fontBytes";

/** Programs and limits that belong to the font as a whole. Everything else is rebuilt or left out. */
const COPIED = ["cvt ", "fpgm", "prep"];
const COMPONENT = { wordArguments: 1, scale: 8, more: 32, scaleXY: 64, scale2x2: 128 };

export class TrueTypeFont {
  readonly glyphCount: number;
  private readonly tables = new Map<string, Uint8Array>();
  private readonly loca: number[];
  private readonly metrics: number;

  constructor(bytes: Uint8Array) {
    const file = new FontReader(bytes);
    ensureFont([0x00010000, 0x74727565].includes(file.u32(0)), "not a TrueType font");
    for (let index = 0; index < file.u16(4); index += 1) {
      const entry = 12 + 16 * index;
      const [offset, length] = [file.u32(entry + 8), file.u32(entry + 12)];
      // Writers of small fonts sometimes state too great a length for the last table.
      if (offset <= bytes.length) this.tables.set(latin1(file.slice(entry, entry + 4)), bytes.subarray(offset, offset + length));
    }
    const [head, maxp] = [this.table("head"), this.table("maxp")];
    this.glyphCount = maxp.u16(4);
    const loca = this.table("loca");
    const isLong = head.i16(50) === 1;
    this.loca = Array.from({ length: this.glyphCount + 1 }, (_, index) => (isLong ? loca.u32(4 * index) : 2 * loca.u16(2 * index)));
    this.metrics = this.table("hhea").u16(34);
    ensureFont(this.metrics > 0, "font without widths");
    this.table("glyf");
    this.table("hmtx");
  }

  private table(tag: string): FontReader {
    const table = this.tables.get(tag);
    ensureFont(table !== undefined, `font without ${tag}`);
    return new FontReader(table);
  }

  /** The character maps as lookups, with their platform and encoding. */
  characterMaps(): { platform: number; encoding: number; lookup: (code: number) => number }[] {
    if (!this.tables.has("cmap")) return [];
    const cmap = this.table("cmap");
    return Array.from({ length: cmap.u16(2) }, (_, index) => {
      const entry = 4 + 8 * index;
      const start = cmap.u32(entry + 4);
      return { platform: cmap.u16(entry), encoding: cmap.u16(entry + 2), lookup: (code: number) => lookUp(cmap, start, code) };
    });
  }

  /** Glyph names of a "post" table that stores them. Standard Macintosh names are left out. */
  glyphNames(): Map<string, number> {
    const names = new Map<string, number>();
    if (!this.tables.has("post")) return names;
    const post = this.table("post");
    if (post.u32(0) !== 0x00020000) return names;
    const count = post.u16(32);
    const strings: string[] = [];
    for (let at = 34 + 2 * count; at < post.bytes.length; at += 1 + post.u8(at)) {
      strings.push(latin1(post.slice(at + 1, Math.min(post.bytes.length, at + 1 + post.u8(at)))));
    }
    for (let glyph = 0; glyph < count; glyph += 1) {
      const name = strings[post.u16(34 + 2 * glyph) - 258];
      if (name && !names.has(name)) names.set(name, glyph);
    }
    return names;
  }

  private outline(glyph: number): Uint8Array {
    if (glyph >= this.glyphCount) return new Uint8Array();
    const [start, end] = [this.loca[glyph], this.loca[glyph + 1]];
    return end > start ? this.table("glyf").slice(start, Math.min(end, this.table("glyf").bytes.length)) : new Uint8Array();
  }

  private metric(glyph: number): Uint8Array {
    const hmtx = this.table("hmtx");
    if (glyph < this.metrics) return hmtx.slice(4 * glyph, 4 * glyph + 4);
    const side = 4 * this.metrics + 2 * (glyph - this.metrics);
    return concat([hmtx.slice(4 * this.metrics - 4, 4 * this.metrics - 2), side + 2 <= hmtx.bytes.length ? hmtx.slice(side, side + 2) : [0, 0]]);
  }

  /**
   * A font with the given glyphs of this one, in the given order. The first must
   * be 0. Parts of composed glyphs follow at the end. `codes` maps a code of one
   * byte to a position in `glyphs`; fonts for CIDs need none.
   */
  subset(glyphs: readonly number[], codes?: ReadonlyMap<number, number>): Uint8Array {
    ensureFont(glyphs[0] === 0, "missing first glyph");
    const order = [...glyphs];
    const places = new Map<number, number>();
    order.forEach((glyph, index) => places.has(glyph) || places.set(glyph, index));
    const outlines: Uint8Array[] = [];
    // The list grows while it is read.
    for (let index = 0; index < order.length; index += 1) {
      const outline = this.outline(order[index]);
      outlines.push(outline.length > 0 && new FontReader(outline).i16(0) < 0 ? this.renumberParts(outline, places, order) : outline);
    }
    ensureFont(order.length < 0xffff, "too many glyphs");
    const offsets = [0];
    const padded = outlines.map((outline) => {
      const size = Math.ceil(outline.length / 4) * 4;
      offsets.push(offsets[offsets.length - 1] + size);
      return concat([outline, new Uint8Array(size - outline.length)]);
    });
    const metrics = order.map((glyph) => this.metric(glyph));
    const head = this.table("head").bytes.slice(0, 54);
    head.set([0, 0, 0, 0], 8);
    // Dates.
    head.fill(0, 20, 36);
    head.set(u16(1), 50);
    const hhea = this.table("hhea").bytes.slice(0, 36);
    hhea.set(u16(order.length), 34);
    const maxp = this.table("maxp").bytes.slice();
    maxp.set(u16(order.length), 4);
    writeLimits(outlines, metrics, { head, hhea, maxp });
    const tables = new Map<string, Uint8Array>([
      ["glyf", concat(padded)],
      ["head", head],
      ["hhea", hhea],
      ["hmtx", concat(metrics)],
      ["loca", concat(offsets.map(u32))],
      ["maxp", maxp],
      // Version 3 stores no names.
      ["post", concat([u32(0x00030000), new Uint8Array(28)])],
    ]);
    if (codes) tables.set("cmap", characterMap(codes));
    for (const tag of COPIED) {
      const table = this.tables.get(tag);
      if (table) tables.set(tag, table);
    }
    return writeTables(tables);
  }

  private renumberParts(outline: Uint8Array, places: Map<number, number>, order: number[]): Uint8Array {
    const copy = outline.slice();
    const reader = new FontReader(copy);
    for (let at = 10, flags = COMPONENT.more; flags & COMPONENT.more; ) {
      flags = reader.u16(at);
      const glyph = reader.u16(at + 2);
      let place = places.get(glyph);
      if (place === undefined) {
        place = order.push(glyph) - 1;
        places.set(glyph, place);
      }
      copy.set(u16(place), at + 2);
      at += 4 + (flags & COMPONENT.wordArguments ? 4 : 2);
      at += flags & COMPONENT.scale ? 2 : flags & COMPONENT.scaleXY ? 4 : flags & COMPONENT.scale2x2 ? 8 : 0;
    }
    return copy;
  }
}

/**
 * Some programs work out these limits from the glyphs they embed, so the old
 * ones could tell of a removed glyph that was larger than those that stay.
 */
function writeLimits(outlines: readonly Uint8Array[], metrics: readonly ArrayLike<number>[], tables: Record<"head" | "hhea" | "maxp", Uint8Array>): void {
  const readers = outlines.map((outline) => new FontReader(outline));
  const drawn = readers.filter(({ bytes }) => bytes.length > 0);
  const edge = (at: number, pick: (...values: number[]) => number) => (drawn.length > 0 ? pick(...drawn.map((reader) => reader.i16(at))) : 0);
  tables.head.set([edge(2, Math.min), edge(4, Math.min), edge(6, Math.max), edge(8, Math.max)].flatMap((value) => u16(value & 0xffff)), 36);
  tables.hhea.set(u16(Math.max(...metrics.map((metric) => metric[0] * 256 + metric[1]))), 10);
  tables.hhea.set(u16(edge(2, Math.min) & 0xffff), 12);
  tables.hhea.fill(0, 14, 16);
  tables.hhea.set(u16(edge(6, Math.max) & 0xffff), 16);
  if (tables.maxp.length < 32) return;

  /** Points, contours and depth of a glyph with its parts. */
  const measure = (index: number, nesting: number): { points: number; contours: number; depth: number; parts: number } => {
    const reader = readers[index];
    ensureFont(reader !== undefined && nesting < 16, "invalid composed glyph");
    if (reader.bytes.length === 0) return { points: 0, contours: 0, depth: 0, parts: 0 };
    const contours = reader.i16(0);
    if (contours >= 0) return { points: contours > 0 ? reader.u16(8 + 2 * contours) + 1 : 0, contours, depth: 0, parts: 0 };
    const total = { points: 0, contours: 0, depth: 1, parts: 0 };
    for (let at = 10, flags = COMPONENT.more; flags & COMPONENT.more; ) {
      flags = reader.u16(at);
      const part = measure(reader.u16(at + 2), nesting + 1);
      total.points += part.points;
      total.contours += part.contours;
      total.depth = Math.max(total.depth, part.depth + 1);
      total.parts += 1;
      at += 4 + (flags & COMPONENT.wordArguments ? 4 : 2);
      at += flags & COMPONENT.scale ? 2 : flags & COMPONENT.scaleXY ? 4 : flags & COMPONENT.scale2x2 ? 8 : 0;
    }
    return total;
  };
  const sizes = outlines.map((_, index) => measure(index, 0));
  const most = (key: "points" | "contours" | "depth" | "parts", isComposed: boolean) =>
    Math.max(0, ...sizes.filter(({ depth }) => depth > 0 === isComposed).map((size) => size[key]));
  tables.maxp.set([most("points", false), most("contours", false), most("points", true), most("contours", true)].flatMap(u16), 6);
  tables.maxp.set([most("parts", true), most("depth", true)].flatMap(u16), 28);
}

function lookUp(cmap: FontReader, start: number, code: number): number {
  const format = cmap.u16(start);
  if (format === 0) return code < 256 ? cmap.u8(start + 6 + code) : 0;
  if (format === 6) {
    const index = code - cmap.u16(start + 6);
    return index >= 0 && index < cmap.u16(start + 8) ? cmap.u16(start + 10 + 2 * index) : 0;
  }
  if (format === 12) {
    for (let group = 0; group < cmap.u32(start + 12); group += 1) {
      const at = start + 16 + 12 * group;
      if (code >= cmap.u32(at) && code <= cmap.u32(at + 4)) return cmap.u32(at + 8) + code - cmap.u32(at);
    }
    return 0;
  }
  ensureFont(format === 4, `character map of format ${format}`);
  if (code > 0xffff) return 0;
  const size = cmap.u16(start + 6);
  for (let at = start + 14; at < start + 14 + size; at += 2) {
    if (code > cmap.u16(at)) continue;
    const first = cmap.u16(at + size + 2);
    if (code < first) return 0;
    const delta = cmap.u16(at + 2 * size + 2);
    const rangeAt = at + 3 * size + 2;
    const range = cmap.u16(rangeAt);
    if (range === 0) return (code + delta) & 0xffff;
    const place = rangeAt + range + 2 * (code - first);
    const glyph = place + 2 <= cmap.bytes.length ? cmap.u16(place) : 0;
    return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
  }
  return 0;
}

/** The two maps that viewers read in a font with an encoding of its own. */
function characterMap(codes: ReadonlyMap<number, number>): Uint8Array {
  const bytes = Uint8Array.from({ length: 256 }, (_, code) => codes.get(code) ?? 0);
  ensureFont([...codes].every(([code, glyph]) => code < 256 && glyph < 256), "too many glyphs");
  const macintosh = concat([u16(0), u16(262), u16(0), bytes]);
  const sorted = [...codes].sort(([a], [b]) => a - b);
  const count = sorted.length + 1;
  const [ends, starts, deltas] = [[] as number[], [] as number[], [] as number[]];
  for (const [code, glyph] of sorted) {
    ends.push(0xf000 + code);
    starts.push(0xf000 + code);
    deltas.push((glyph - 0xf000 - code) & 0xffff);
  }
  ends.push(0xffff);
  starts.push(0xffff);
  deltas.push(1);
  const power = 2 ** Math.floor(Math.log2(count));
  const microsoft = concat([
    u16(4), u16(16 + 8 * count), u16(0), u16(2 * count), u16(2 * power), u16(Math.log2(power)), u16(2 * count - 2 * power),
    ...ends.map(u16), u16(0), ...starts.map(u16), ...deltas.map(u16), ...ends.map(() => u16(0)),
  ]);
  return concat([u16(0), u16(2), u16(1), u16(0), u32(20), u16(3), u16(0), u32(20 + macintosh.length), macintosh, microsoft]);
}

function checksum(bytes: Uint8Array): number {
  let sum = 0;
  for (let index = 0; index < bytes.length; index += 4) {
    sum = (sum + (((bytes[index] << 24) | ((bytes[index + 1] ?? 0) << 16) | ((bytes[index + 2] ?? 0) << 8) | (bytes[index + 3] ?? 0)) >>> 0)) >>> 0;
  }
  return sum;
}

function writeTables(tables: ReadonlyMap<string, Uint8Array>): Uint8Array {
  const sorted = [...tables].sort(([a], [b]) => (a < b ? -1 : 1));
  const power = 2 ** Math.floor(Math.log2(sorted.length));
  const entries: ArrayLike<number>[] = [u32(0x00010000), u16(sorted.length), u16(16 * power), u16(Math.log2(power)), u16(16 * (sorted.length - power))];
  const data: ArrayLike<number>[] = [];
  let offset = 12 + 16 * sorted.length;
  let head = 0;
  for (const [tag, table] of sorted) {
    if (tag === "head") head = offset;
    entries.push(latin1Bytes(tag), u32(checksum(table)), u32(offset), u32(table.length));
    const size = Math.ceil(table.length / 4) * 4;
    data.push(table, new Uint8Array(size - table.length));
    offset += size;
  }
  const file = concat([...entries, ...data]);
  file.set(u32((0xb1b0afba - checksum(file)) >>> 0), head + 8);
  return file;
}
