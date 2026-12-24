import { PDFArray, type PDFContext, PDFDict, PDFHexString, PDFName, PDFNumber, type PDFObject, PDFStream, PDFString } from "@cantoo/pdf-lib";

import { CffFont } from "./cffSubset";
import { CharacterMap, writeUnicodeMap } from "./cmap";
import { findResourceNames } from "./contentStream";
import { ensureFont, FontReader, latin1 } from "./fontBytes";
import { baseEncoding, isMeaningfulName, nameToText } from "./glyphNames";
import { resolve } from "./pageResources";
import { decodeStream, nameText, readNumber } from "./streams";
import { TrueTypeFont } from "./trueTypeSubset";
import { Type1Font } from "./type1Subset";

const name = (value: string) => PDFName.of(value);
const NOTDEF = ".notdef";
/** For icons and other glyphs without a text. Viewers would make up a letter from the number. */
export const UNKNOWN = "\ufffd";
const SPACE = 32;
const PLAIN_CODES = Array.from({ length: 126 - SPACE }, (_, index) => SPACE + 1 + index);
const [SYMBOLIC, NONSYMBOLIC] = [4, 32];
const DESCRIPTOR_KEYS = [
  "Type", "FontName", "Flags", "FontBBox", "ItalicAngle", "Ascent", "Descent", "Leading", "CapHeight", "XHeight", "StemV", "StemH",
  "MissingWidth", "FontStretch", "FontWeight",
];

type Program =
  | { readonly kind: "trueType"; readonly font: TrueTypeFont }
  | { readonly kind: "cff"; readonly font: CffFont }
  | { readonly kind: "type1"; readonly font: Type1Font };

export interface CleaningOptions {
  /** Six letters that mark a font as a part of another. */
  readonly tag: string;
  /** True if the content widens spaces, which goes by the code 32. */
  readonly keepsSpaceCode: boolean;
}

/**
 * A font and the characters that content shows with it. Cleaning leaves nothing
 * else in it. Characters also get new numbers in the order of their use: many
 * programs number them in the order in which the whole document uses them, so the
 * old numbers would tell in which order removed text used the letters that stay.
 */
export class UsedFont {
  readonly pages = new Set<number>();
  readonly isType3: boolean;
  private readonly codes = new Set<number>();
  private readonly isComposite: boolean;
  private encodingMap: CharacterMap | "identity" | "opaque" | undefined;

  constructor(private readonly context: PDFContext, readonly dict: PDFDict) {
    const kind = nameText(this.get(dict, "Subtype"));
    this.isType3 = kind === "Type3";
    this.isComposite = kind === "Type0";
    ensureFont(this.isType3 || this.isComposite || ["Type1", "MMType1", "TrueType"].includes(kind ?? ""), "unknown kind of font");
  }

  private get(dict: PDFDict | undefined, key: string): PDFObject | undefined {
    return resolve(this.context, dict?.get(name(key)));
  }
  private dictOf(value: PDFObject | undefined): PDFDict | undefined {
    const object = resolve(this.context, value);
    return object instanceof PDFDict ? object : undefined;
  }
  private items(value: PDFObject | undefined): (PDFObject | undefined)[] {
    const object = resolve(this.context, value);
    return object instanceof PDFArray ? object.asArray().map((item) => resolve(this.context, item)) : [];
  }
  private bytesOf(stream: PDFStream): Uint8Array {
    return decodeStream(this.context, stream).bytes;
  }

  /** Notes the characters of a shown string and returns their codes. */
  show(bytes: Uint8Array): number[] {
    const codes = this.split(bytes);
    codes.forEach((code) => this.codes.add(code));
    return codes;
  }

  private split(bytes: Uint8Array): number[] {
    if (!this.isComposite) return [...bytes];
    this.encodingMap ??= this.readEncodingMap();
    if (this.encodingMap === "opaque") return [];
    if (this.encodingMap !== "identity") return this.encodingMap.split(bytes);
    ensureFont(bytes.length % 2 === 0, "half a character");
    return Array.from({ length: bytes.length / 2 }, (_, index) => bytes[2 * index] * 256 + bytes[2 * index + 1]);
  }

  private readEncodingMap(): CharacterMap | "identity" | "opaque" {
    const encoding = this.get(this.dict, "Encoding");
    if (encoding instanceof PDFStream) {
      ensureFont(!encoding.dict.has(name("UseCMap")), "character map that needs another");
      return new CharacterMap(this.bytesOf(encoding));
    }
    const known = nameText(encoding);
    if (known === "Identity-H" || known === "Identity-V") return "identity";
    // Its table is not at hand, so this is only safe if the font tells nothing about its use.
    const descendant = this.dictOf(this.items(this.dict.get(name("DescendantFonts")))[0]);
    const isPlain = !this.dict.has(name("ToUnicode")) && !this.programStream(this.dictOf(descendant?.get(name("FontDescriptor")))) &&
      !descendant?.has(name("W")) && !descendant?.has(name("W2"));
    ensureFont(known !== undefined && isPlain, "predefined character map");
    return "opaque";
  }

  /** The drawing of a character in a Type 3 font. */
  glyphProcedure(code: number): PDFStream | undefined {
    const glyph = this.readEncoding().differences.get(code);
    const procedures = this.dictOf(this.dict.get(name("CharProcs")));
    const key = glyph === undefined ? undefined : procedures?.keys().find((item) => nameText(item) === glyph);
    const stream = resolve(this.context, key && procedures?.get(key));
    return stream instanceof PDFStream ? stream : undefined;
  }

  /**
   * Leaves only what the shown characters need. Returns how each code is written
   * from now on, or undefined if strings must stay as they are. Throws
   * UnsafeFontError if the result is not certain.
   */
  clean(options: CleaningOptions): ((codes: readonly number[]) => Uint8Array) | undefined {
    if (this.codes.size === 0 && this.encodingMap !== "opaque") {
      this.replace({ Type: "Font", Subtype: "Type1", BaseFont: "Helvetica" });
      return () => new Uint8Array();
    }
    if (this.encodingMap === "opaque") {
      const descendant = this.dictOf(this.items(this.dict.get(name("DescendantFonts")))[0]);
      const descriptor = this.dictOf(descendant?.get(name("FontDescriptor")));
      if (descendant && descriptor) descendant.set(name("FontDescriptor"), this.cleanDescriptor(descriptor, undefined));
      return undefined;
    }
    const codes = this.isComposite ? this.cleanComposite(options) : this.isType3 ? this.cleanType3(options) : this.cleanSimple(options);
    return (shown) => Uint8Array.from(shown.flatMap((code) => {
      const renamed = codes.get(code) as number;
      return this.isComposite ? [renamed >> 8, renamed & 255] : [renamed];
    }));
  }

  /** True if the font has texts or glyph names for characters that were not shown. */
  hasUnused(): boolean {
    const map = this.get(this.dict, "ToUnicode");
    const listed = map instanceof PDFStream ? new CharacterMap(this.bytesOf(map)).codes() : [];
    const named = this.isComposite ? [] : [...this.readEncoding().differences.keys()];
    return listed === undefined || [...listed, ...named].some((code) => !this.codes.has(code));
  }

  private replace(entries: Record<string, unknown>): void {
    const kept = this.context.obj(entries as never) as unknown as PDFDict;
    this.dict.keys().forEach((key) => this.dict.delete(key));
    kept.entries().forEach(([key, value]) => this.dict.set(key, value));
  }

  // --- Parts that fonts have in common ---------------------------------------

  private programStream(descriptor: PDFDict | undefined): PDFStream | undefined {
    for (const key of ["FontFile", "FontFile2", "FontFile3"]) {
      const stream = this.get(descriptor, key);
      if (stream instanceof PDFStream) return stream;
    }
    return undefined;
  }

  private readProgram(descriptor: PDFDict | undefined): Program | undefined {
    const stream = this.programStream(descriptor);
    if (!stream) return undefined;
    const bytes = this.bytesOf(stream);
    const start = latin1(bytes.subarray(0, 4));
    if (start === "OTTO") {
      const file = new FontReader(bytes);
      for (let index = 0; index < file.u16(4); index += 1) {
        const entry = 12 + 16 * index;
        if (latin1(file.slice(entry, entry + 4)) !== "CFF ") continue;
        const offset = file.u32(entry + 8);
        return { kind: "cff", font: new CffFont(file.slice(offset, offset + file.u32(entry + 12))) };
      }
    }
    if (start.startsWith("%!") || bytes[0] === 0x80) return { kind: "type1", font: new Type1Font(bytes) };
    if (bytes[0] === 1 && bytes[1] === 0 && bytes[2] >= 4) return { kind: "cff", font: new CffFont(bytes) };
    return { kind: "trueType", font: new TrueTypeFont(bytes) };
  }

  private cleanDescriptor(descriptor: PDFDict | undefined, baseFont: string | undefined, program?: { key: string; bytes: Uint8Array; entries: object }) {
    const copy = this.context.obj({}) as unknown as PDFDict;
    for (const key of DESCRIPTOR_KEYS) {
      const value = this.get(descriptor, key);
      if (value) copy.set(name(key), value.clone());
    }
    if (baseFont) copy.set(name("FontName"), name(baseFont));
    if (program) {
      const stream = this.context.flateStream(program.bytes, program.entries as never);
      copy.set(name(program.key), this.context.register(stream));
    }
    return this.context.register(copy);
  }

  /** The name without the old tag, which can be computed from the characters. */
  private fontName(dict: PDFDict, tag: string | undefined): string {
    const plain = (nameText(this.get(dict, "BaseFont")) ?? "Font").replace(/^[A-Z]{6}\+/, "");
    return tag ? `${tag}+${plain}` : plain;
  }

  private readTexts(): (code: number) => string | undefined {
    const value = this.get(this.dict, "ToUnicode");
    if (value instanceof PDFStream) {
      ensureFont(!value.dict.has(name("UseCMap")), "character map that needs another");
      const map = new CharacterMap(this.bytesOf(value));
      return (code) => map.textOf(code);
    }
    return value ? (code) => String.fromCharCode(code) : () => undefined;
  }

  private writeTexts(texts: ReadonlyMap<number, string>) {
    return texts.size > 0 ? { ToUnicode: this.context.register(this.context.flateStream(writeUnicodeMap(texts, this.isComposite ? 2 : 1))) } : {};
  }

  // --- Fonts with codes of one byte -------------------------------------------

  private readEncoding(): { base: readonly string[] | undefined; differences: Map<number, string>; exists: boolean } {
    const encoding = this.get(this.dict, "Encoding");
    const differences = new Map<number, string>();
    const baseName = encoding instanceof PDFDict ? nameText(this.get(encoding, "BaseEncoding")) : nameText(encoding);
    const base = baseName === undefined ? undefined : baseEncoding(baseName);
    ensureFont(baseName === undefined || base !== undefined, "unknown encoding");
    if (encoding instanceof PDFDict) {
      let code = 0;
      for (const item of this.items(encoding.get(name("Differences")))) {
        if (item instanceof PDFNumber) code = item.asNumber();
        else {
          differences.set(code, nameText(item) ?? NOTDEF);
          code += 1;
        }
      }
    }
    return { base, differences, exists: encoding !== undefined };
  }

  /** New codes in the order of use. Those for which `isFixed` holds stay. */
  private renumber(keepsSpaceCode: boolean, isFixed: (code: number) => boolean = () => false): Map<number, number> {
    const renumbered = new Map<number, number>();
    for (const code of this.codes) if (isFixed(code) || (code === SPACE && keepsSpaceCode)) renumbered.set(code, code);
    const taken = new Set(renumbered.values());
    let next = 1;
    for (const code of this.codes) {
      if (renumbered.has(code)) continue;
      while (next === SPACE || taken.has(next)) next += 1;
      ensureFont(next < 256, "too many characters");
      renumbered.set(code, next);
      next += 1;
    }
    return renumbered;
  }

  /** FirstChar, LastChar and Widths for the new codes. */
  private writeWidths(codes: ReadonlyMap<number, number>, descriptor: PDFDict | undefined): Record<string, unknown> {
    const widths = this.items(this.dict.get(name("Widths")));
    if (widths.length === 0) return {};
    const start = readNumber(this.context, this.dict, "FirstChar") ?? 0;
    const missing = (descriptor && readNumber(this.context, descriptor, "MissingWidth")) ?? 0;
    const [first, last] = [Math.min(...codes.values()), Math.max(...codes.values())];
    const list = Array.from({ length: last - first + 1 }, () => 0);
    for (const [code, renumbered] of codes) {
      const width = widths[code - start];
      list[renumbered - first] = width instanceof PDFNumber ? width.asNumber() : missing;
    }
    return { FirstChar: first, LastChar: last, Widths: list };
  }

  /** True if the widths cover every plain letter, used or not, so that they tell nothing. Viewers fit their own font to them. */
  private hasAllWidths(): boolean {
    const encoding = this.get(this.dict, "Encoding");
    if (encoding instanceof PDFDict && encoding.has(name("Differences"))) return false;
    const widths = this.items(this.dict.get(name("Widths")));
    const start = readNumber(this.context, this.dict, "FirstChar") ?? 0;
    return PLAIN_CODES.every((code) => {
      const width = widths[code - start];
      return width instanceof PDFNumber && width.asNumber() > 0;
    });
  }

  private copyWidths(): Record<string, unknown> {
    return Object.fromEntries(["FirstChar", "LastChar", "Widths"].map((key) => [key, this.get(this.dict, key)]));
  }

  private writeDifferences(names: ReadonlyMap<number, string>, base?: string): Record<string, unknown> {
    const list: (number | string)[] = [];
    let previous = NaN;
    for (const [code, glyph] of [...names].sort(([a], [b]) => a - b)) {
      if (code !== previous + 1) list.push(code);
      list.push(glyph);
      previous = code;
    }
    const encoding = this.context.obj({ Type: "Encoding", ...(base ? { BaseEncoding: base } : {}) }) as unknown as PDFDict;
    // Through names, because `obj` would not write unusual ones correctly.
    const array = PDFArray.withContext(this.context);
    list.forEach((item) => array.push(typeof item === "number" ? PDFNumber.of(item) : name(item)));
    if (list.length > 0) encoding.set(name("Differences"), array);
    return { Encoding: encoding };
  }

  private cleanSimple({ tag, keepsSpaceCode }: CleaningOptions): Map<number, number> {
    const descriptor = this.dictOf(this.dict.get(name("FontDescriptor")));
    const program = this.readProgram(descriptor);
    if (!program) return this.cleanReferenced(descriptor, keepsSpaceCode);
    const codes = this.renumber(keepsSpaceCode);
    const texts = this.readTexts();
    const encoding = this.readEncoding();
    const baseFont = this.fontName(this.dict, tag);
    const newTexts = new Map<number, string>();
    let file: { key: string; bytes: Uint8Array; entries: object };
    let drawn: Record<string, unknown>;
    let subtype = "Type1";
    if (program.kind === "trueType") {
      const flags = (descriptor && readNumber(this.context, descriptor, "Flags")) ?? SYMBOLIC;
      const glyphs = [0];
      const places = new Map<number, number>();
      const find = glyphFinder(program.font, encoding, (flags & SYMBOLIC) !== 0 && (flags & NONSYMBOLIC) === 0, texts);
      for (const [code, renumbered] of codes) {
        const glyph = find(code);
        if (glyph > 0) places.set(renumbered, glyphs.includes(glyph) ? glyphs.indexOf(glyph) : glyphs.push(glyph) - 1);
        const label = encoding.differences.get(code) ?? encoding.base?.[code];
        const text = texts(code) ?? (label && spelledOut(label));
        newTexts.set(renumbered, text || UNKNOWN);
      }
      const bytes = program.font.subset(glyphs, places);
      file = { key: "FontFile2", bytes, entries: { Length1: bytes.length } };
      subtype = "TrueType";
      drawn = {};
    } else {
      const { font } = program;
      const builtIn = encoding.base ? undefined : font.builtInEncoding();
      const available = program.kind === "cff" ? program.font.glyphNames() : undefined;
      const names = new Map<number, string>();
      const renamed = new Map<string, string>();
      for (const [code, renumbered] of codes) {
        const label = encoding.differences.get(code) ?? (encoding.base ? encoding.base[code] : builtIn?.get(code)) ?? NOTDEF;
        const exists = label !== NOTDEF && (available ? available.has(label) : (font as Type1Font).has(label));
        if (exists && !renamed.has(label)) renamed.set(label, keepsMeaning(label, texts(code)) ? label : `kept${renumbered}`);
        names.set(renumbered, renamed.get(label) ?? NOTDEF);
        newTexts.set(renumbered, texts(code) || spelledOut(label) || UNKNOWN);
      }
      if (available) {
        const glyphs = [0, ...[...renamed.keys()].map((label) => available.get(label) as number)];
        file = { key: "FontFile3", bytes: (font as CffFont).subset(glyphs, { names: [NOTDEF, ...renamed.values()] }), entries: { Subtype: "Type1C" } };
      } else {
        const { bytes, lengths } = (font as Type1Font).subset(renamed);
        file = { key: "FontFile", bytes, entries: { Length1: lengths[0], Length2: lengths[1], Length3: lengths[2] } };
      }
      drawn = this.writeDifferences(names);
    }
    const newDescriptor = this.cleanDescriptor(descriptor, baseFont, file);
    if (program.kind === "trueType") {
      const own = this.dictOf(newDescriptor) as PDFDict;
      const flags = readNumber(this.context, own, "Flags") ?? 0;
      own.set(name("Flags"), PDFNumber.of((flags & ~NONSYMBOLIC) | SYMBOLIC));
    }
    this.replace({
      Type: "Font", Subtype: subtype, BaseFont: baseFont, ...this.writeWidths(codes, descriptor), FontDescriptor: newDescriptor, ...drawn,
      ...this.writeTexts(newTexts),
    });
    return codes;
  }

  /** A font that is only named, so that viewers use their own. */
  private cleanReferenced(descriptor: PDFDict | undefined, keepsSpaceCode: boolean): Map<number, number> {
    const { base, differences, exists } = this.readEncoding();
    const codes = this.renumber(keepsSpaceCode, (code) => {
      const label = differences.get(code);
      return label === undefined || label === (base ?? baseEncoding("StandardEncoding"))?.[code];
    });
    const texts = this.readTexts();
    const newTexts = new Map<number, string>();
    const names = new Map<number, string>();
    for (const [code, renumbered] of codes) {
      const [text, label] = [texts(code), differences.get(code)];
      if (text) newTexts.set(renumbered, text);
      if (label) names.set(renumbered, label);
    }
    const encoding = this.get(this.dict, "Encoding");
    const baseName = encoding instanceof PDFDict ? nameText(this.get(encoding, "BaseEncoding")) : undefined;
    this.replace({
      Type: "Font", Subtype: nameText(this.get(this.dict, "Subtype")), BaseFont: this.fontName(this.dict, undefined),
      ...(this.hasAllWidths() ? this.copyWidths() : this.writeWidths(codes, descriptor)),
      ...(descriptor ? { FontDescriptor: this.cleanDescriptor(descriptor, this.fontName(this.dict, undefined)) } : {}),
      ...(!exists ? {} : encoding instanceof PDFDict ? this.writeDifferences(names, baseName) : { Encoding: encoding }),
      ...this.writeTexts(newTexts),
    });
    return codes;
  }

  private cleanType3({ keepsSpaceCode }: CleaningOptions): Map<number, number> {
    const codes = this.renumber(keepsSpaceCode);
    const texts = this.readTexts();
    const { differences } = this.readEncoding();
    const newTexts = new Map<number, string>();
    const names = new Map<number, string>();
    const renamed = new Map<string, string>();
    const procedures = this.context.obj({}) as unknown as PDFDict;
    const contents: Uint8Array[] = [];
    for (const [code, renumbered] of codes) {
      const [label, procedure] = [differences.get(code), this.glyphProcedure(code)];
      newTexts.set(renumbered, texts(code) || (label && spelledOut(label)) || UNKNOWN);
      if (label === undefined || !procedure) continue;
      const known = renamed.get(label);
      const chosen = known ?? (keepsMeaning(label, texts(code)) ? label : `kept${renumbered}`);
      names.set(renumbered, chosen);
      if (known) continue;
      renamed.set(label, chosen);
      procedures.set(name(chosen), procedure.dict.context.getObjectRef(procedure) ?? this.context.register(procedure));
      contents.push(this.bytesOf(procedure));
    }
    const resources = this.dictOf(this.dict.get(name("Resources")));
    let ownResources = {};
    if (resources) {
      const used = new Map<string, Set<string>>();
      for (const bytes of contents) {
        for (const [category, wanted] of findResourceNames([bytes])) used.set(category, new Set([...(used.get(category) ?? []), ...wanted]));
      }
      const copy = this.context.obj({}) as unknown as PDFDict;
      for (const [category, wanted] of used) {
        const group = this.dictOf(resources.get(name(category)));
        const kept = this.context.obj({}) as unknown as PDFDict;
        group?.entries().forEach(([key, value]) => wanted.has(nameText(key) ?? "") && kept.set(key, value));
        copy.set(name(category), kept);
      }
      ownResources = { Resources: copy };
    }
    const encoding = this.writeDifferences(names);
    const [box, matrix] = [this.get(this.dict, "FontBBox"), this.get(this.dict, "FontMatrix")];
    this.replace({
      Type: "Font", Subtype: "Type3", ...(box ? { FontBBox: box } : {}), ...(matrix ? { FontMatrix: matrix } : {}),
      CharProcs: procedures, ...this.writeWidths(codes, undefined), ...ownResources, ...encoding, ...this.writeTexts(newTexts),
    });
    return codes;
  }

  // --- Fonts with codes of several bytes ---------------------------------------

  private cleanComposite({ tag }: CleaningOptions): Map<number, number> {
    const descendant = this.dictOf(this.items(this.dict.get(name("DescendantFonts")))[0]);
    ensureFont(descendant !== undefined, "font without its descendant");
    const map = this.encodingMap as CharacterMap | "identity";
    const cidOf = (code: number) => (map === "identity" ? code : map.cidOf(code));
    const descriptor = this.dictOf(descendant.get(name("FontDescriptor")));
    const program = this.readProgram(descriptor);
    const info = this.dictOf(descendant.get(name("CIDSystemInfo")));
    const ordering = this.get(info, "Ordering");
    const collection = ordering instanceof PDFString || ordering instanceof PDFHexString ? ordering.decodeText() : "Identity";
    // Numbers of a public collection say which character it is, and nothing about the order of use.
    const isPublic = ["Japan1", "GB1", "CNS1", "Korea1", "KR"].includes(collection);
    const keepsNumbers = isPublic || !program;

    const texts = this.readTexts();
    const [codes, cids, newTexts] = [new Map<number, number>(), new Map<number, number>(), new Map<number, string>()];
    let next = 1;
    for (const code of this.codes) {
      const cid = cidOf(code);
      const renumbered = keepsNumbers ? cid : next;
      next += 1;
      ensureFont(renumbered <= 0xffff, "too many characters");
      codes.set(code, renumbered);
      cids.set(renumbered, cid);
      const text = texts(code);
      ensureFont(!newTexts.has(renumbered) || newTexts.get(renumbered) === text, "one glyph with two texts");
      if (text || !keepsNumbers) newTexts.set(renumbered, text || UNKNOWN);
    }

    const isTrueType = nameText(this.get(descendant, "Subtype")) === "CIDFontType2";
    let file: { key: string; bytes: Uint8Array; entries: object } | undefined;
    let glyphMap: Record<string, unknown> = {};
    if (program) {
      ensureFont(program.kind !== "type1" && isTrueType === (program.kind === "trueType"), "font program of another kind");
      const mapping = this.get(descendant, "CIDToGIDMap");
      const table = mapping instanceof PDFStream ? this.bytesOf(mapping) : undefined;
      const glyphOf = (cid: number) =>
        program.kind === "cff" ? program.font.glyphOfCid(cid) : table ? (table[2 * cid] ?? 0) * 256 + (table[2 * cid + 1] ?? 0) : cid;
      const chosen = [...cids].map(([renumbered, cid]) => [renumbered, glyphOf(cid)]).filter(([, glyph]) => glyph > 0 && glyph < program.font.glyphCount);
      const glyphs = [0, ...chosen.map(([, glyph]) => glyph)];
      if (program.kind === "trueType") {
        const bytes = program.font.subset(glyphs);
        file = { key: "FontFile2", bytes, entries: { Length1: bytes.length } };
        if (chosen.every(([renumbered], index) => renumbered === index + 1) && chosen.length === cids.size) glyphMap = { CIDToGIDMap: "Identity" };
        else {
          const places = new Uint8Array(2 * Math.max(0, ...cids.keys()) + 2);
          chosen.forEach(([renumbered], index) => places.set([(index + 1) >> 8, (index + 1) & 255], 2 * renumbered));
          glyphMap = { CIDToGIDMap: this.context.register(this.context.flateStream(places)) };
        }
      } else file = { key: "FontFile3", bytes: program.font.subset(glyphs, { cids: [0, ...chosen.map(([cid]) => cid)] }), entries: { Subtype: "CIDFontType0C" } };
    }

    const baseFont = this.fontName(this.dict, program && tag);
    const ownName = this.fontName(descendant, program && tag);
    const vertical: Record<string, unknown> = {};
    for (const key of ["DW", "DW2"]) if (this.get(descendant, key)) vertical[key] = this.get(descendant, key);
    const [widths, heights] = [this.writeMetrics(descendant, "W", 1, cids), this.writeMetrics(descendant, "W2", 3, cids)];
    const newDescendant = this.context.register(this.context.obj({
      Type: "Font", Subtype: isTrueType ? "CIDFontType2" : "CIDFontType0", BaseFont: ownName,
      CIDSystemInfo: isPublic || !program
        ? { Registry: PDFString.of("Adobe"), Ordering: PDFString.of(collection), Supplement: (info && readNumber(this.context, info, "Supplement")) ?? 0 }
        : { Registry: PDFString.of("Adobe"), Ordering: PDFString.of("Identity"), Supplement: 0 },
      ...(descriptor ? { FontDescriptor: this.cleanDescriptor(descriptor, ownName, file) } : {}),
      ...vertical, ...(widths ? { W: widths } : {}), ...(heights ? { W2: heights } : {}), ...glyphMap,
    } as never));
    const isVertical = map === "identity" ? nameText(this.get(this.dict, "Encoding")) === "Identity-V" : map.isVertical;
    this.replace({
      Type: "Font", Subtype: "Type0", BaseFont: baseFont, Encoding: isVertical ? "Identity-V" : "Identity-H", DescendantFonts: [newDescendant],
      ...this.writeTexts(newTexts),
    });
    return codes;
  }

  /** Rebuilds W or W2, which hold `size` numbers per character. */
  private writeMetrics(descendant: PDFDict, key: string, size: number, cids: ReadonlyMap<number, number>): unknown[] | undefined {
    const items = this.items(descendant.get(name(key)));
    if (items.length === 0) return undefined;
    const values = (list: readonly (PDFObject | undefined)[]) => list.map((item) => (item instanceof PDFNumber ? item.asNumber() : 0));
    const singles = new Map<number, number[]>();
    const ranges: { from: number; to: number; numbers: number[] }[] = [];
    for (let index = 0; index < items.length; ) {
      const first = items[index];
      ensureFont(first instanceof PDFNumber, "invalid widths");
      const second = items[index + 1];
      if (second instanceof PDFArray) {
        const list = values(this.items(second));
        for (let at = 0; at + size <= list.length; at += size) singles.set(first.asNumber() + at / size, list.slice(at, at + size));
        index += 2;
      } else {
        ensureFont(second instanceof PDFNumber, "invalid widths");
        ranges.push({ from: first.asNumber(), to: second.asNumber(), numbers: values(items.slice(index + 2, index + 2 + size)) });
        index += 2 + size;
      }
    }
    const written: [number, number[]][] = [];
    for (const [renumbered, cid] of [...cids].sort(([a], [b]) => a - b)) {
      const numbers = singles.get(cid) ?? ranges.find(({ from, to }) => cid >= from && cid <= to)?.numbers;
      if (!numbers) continue;
      const last = written.at(-1);
      if (last && last[0] + last[1].length / size === renumbered) last[1].push(...numbers);
      else written.push([renumbered, [...numbers]]);
    }
    return written.length > 0 ? written.flat() : undefined;
  }
}

/** The text of a glyph name, with ligatures as separate letters, as people search for them. */
const spelledOut = (label: string) => nameToText(label)?.replace(/[\ufb00-\ufb04]/g, (ligature) => ligature.normalize("NFKC"));

/** False for names such as g12, or single letters that only count, which tell the old order. */
function keepsMeaning(label: string, text: string | undefined): boolean {
  const known = nameToText(label);
  return isMeaningfulName(label) && (known === undefined || text === undefined || known.normalize("NFKC") === text.normalize("NFKC"));
}

/**
 * Viewers find the glyph of a code in a TrueType font in different ways. The
 * result counts only if the ways that apply lead to the same glyph.
 */
function glyphFinder(
  font: TrueTypeFont,
  { base, differences, exists }: { base: readonly string[] | undefined; differences: ReadonlyMap<number, string>; exists: boolean },
  isSymbolic: boolean,
  texts: (code: number) => string | undefined,
): (code: number) => number {
  const maps = font.characterMaps();
  const byName = font.glyphNames();
  const [standard, macintosh] = [baseEncoding("StandardEncoding"), baseEncoding("MacRomanEncoding")];
  const isUnicode = ({ platform, encoding }: { platform: number; encoding: number }) => platform === 0 || (platform === 3 && encoding !== 0);
  const throughCode = (code: number): number[] => {
    if (maps.length === 0) return [code < font.glyphCount ? code : 0];
    return maps.filter((map) => !isUnicode(map)).map(({ platform, lookup }) =>
      platform === 3 ? [code, 0xf000 + code, 0xf100 + code, 0xf200 + code].map(lookup).find((glyph) => glyph > 0) ?? 0 : lookup(code));
  };
  const throughName = (code: number): number[] => {
    const label = differences.get(code) ?? (base ?? standard)?.[code];
    if (!label || label === NOTDEF) return [];
    const text = nameToText(label) ?? texts(code);
    const unicode = text && [...text].length === 1 ? text.codePointAt(0) : undefined;
    return [
      ...(unicode === undefined ? [] : maps.filter(isUnicode).map(({ lookup }) => lookup(unicode))),
      ...maps.filter(({ platform }) => platform === 1).map(({ lookup }) => (macintosh?.includes(label) ? lookup(macintosh.indexOf(label)) : 0)),
      byName.get(label) ?? 0,
    ];
  };
  const throughUnicode = (code: number) => maps.filter(isUnicode).map(({ lookup }) => lookup(code));
  return (code) => {
    const ways = exists && !isSymbolic
      ? [throughName(code), throughCode(code)]
      : exists ? [[...throughCode(code), ...throughName(code)]] : [throughCode(code), throughUnicode(code)];
    for (const way of ways) {
      const found = new Set(way.filter((glyph) => glyph > 0));
      ensureFont(found.size <= 1, "code with several glyphs");
      for (const glyph of found) return glyph;
    }
    return 0;
  };
}
