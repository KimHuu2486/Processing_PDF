/** Fonts that hold only the letters of one text, numbered in the order of their first use, as many programs write them. */
import { readFileSync } from "node:fs";

import { type PDFDocument, PDFName, type PDFRef, PDFString } from "@cantoo/pdf-lib";

import { CffFont } from "../pdf/cffSubset";
import { writeUnicodeMap } from "../pdf/cmap";
import { concat, latin1Bytes } from "../pdf/fontBytes";
import { TrueTypeFont } from "../pdf/trueTypeSubset";

export const FONT_KINDS = [
  "TrueType", "Type0 TrueType", "Type0 TrueType with a glyph map", "Type0 CFF", "Type1C", "Type1", "Type3", "named only",
] as const;
export type FontKind = (typeof FONT_KINDS)[number];

export interface SubsetFont {
  readonly ref: PDFRef;
  /** The text as a string of the page content. */
  encode(text: string): string;
}

/** Every letter has a width of its own, so that a width gives it away. Poppler fits substitutes to the "m", here as in Helvetica. */
export const widthOf = (letter: string) => (letter === "m" ? 833 : 400 + letter.charCodeAt(0));
const labelOf = (letter: string) => (letter === " " ? "space" : letter);
const read = (path: string) => new Uint8Array(readFileSync(path));

function encrypt(bytes: Uint8Array, start: number): Uint8Array {
  let key = start;
  return concat([new Uint8Array(4), bytes]).map((byte) => {
    const cipher = byte ^ (key >> 8);
    key = ((cipher + key) * 52845 + 22719) & 0xffff;
    return cipher;
  });
}

/** A Type 1 font whose letters are bars of different heights. */
function type1(letters: readonly string[]): { bytes: Uint8Array; lengths: number[] } {
  const number = (value: number) => (value <= 107 ? [value + 139] : [247 + ((value - 108) >> 8), (value - 108) & 255]);
  const outline = (letter: string | undefined) => Uint8Array.from([
    ...number(0), ...number(letter ? widthOf(letter) : 500), 13,
    ...(letter && letter !== " " ? [...number(50), ...number(0), 21, ...number(300), 6, ...number(4 * letter.charCodeAt(0)), 7, ...number(200), 6, 9] : []), 14,
  ]);
  const head = latin1Bytes(
    "%!PS-AdobeFont-1.0: Bars\n8 dict begin\n/FontName /Bars def\n/PaintType 0 def\n/FontType 1 def\n/FontMatrix [0.001 0 0 0.001 0 0] readonly def\n" +
    "/Encoding StandardEncoding def\n/FontBBox {0 0 600 600} readonly def\ncurrentdict end\ncurrentfile eexec\n",
  );
  const parts = [latin1Bytes(
    "dup /Private 8 dict dup begin\n/RD {string currentfile exch readstring pop} executeonly def\n/ND {noaccess def} executeonly def\n/NP {noaccess put} executeonly def\n" +
    `/BlueValues [] def\n/password 5839 def\n2 index /CharStrings ${letters.length + 1} dict dup begin\n`,
  )];
  for (const letter of [undefined, ...letters]) {
    const data = encrypt(outline(letter), 4330);
    parts.push(latin1Bytes(`/${letter ? labelOf(letter) : ".notdef"} ${data.length} RD `), data, latin1Bytes(" ND\n"));
  }
  parts.push(latin1Bytes("end\nend\nreadonly put\nnoaccess put\ndup /FontName get exch definefont pop\nmark currentfile closefile\n"));
  const secret = encrypt(concat(parts), 55665);
  const tail = latin1Bytes(`${`${"0".repeat(64)}\n`.repeat(8)}cleartomark\n`);
  return { bytes: concat([head, secret, tail]), lengths: [head.length, secret.length, tail.length] };
}

export function embedSubsetFont(document: PDFDocument, kind: FontKind, usage: string): SubsetFont {
  const { context } = document;
  const letters = [...new Set(usage)];
  const isWide = kind.startsWith("Type0");
  const codeOf = (letter: string) => {
    const index = letters.indexOf(letter);
    if (index < 0) throw new Error(`${letter} is not in the font`);
    return kind === "named only" ? 128 + index : index + 1;
  };
  const stream = (bytes: Uint8Array | string, entries: object = {}) => context.register(context.flateStream(bytes as Uint8Array, entries as never));
  const texts = stream(writeUnicodeMap(new Map(letters.map((letter) => [codeOf(letter), letter])), isWide ? 2 : 1));
  const widths = letters.map(widthOf);
  const simple = {
    Type: "Font", FirstChar: codeOf(letters[0]), LastChar: codeOf(letters[letters.length - 1]), Widths: widths, ToUnicode: texts,
  };
  const differences = { Type: "Encoding", Differences: [codeOf(letters[0]), ...letters.map(labelOf)] };
  const descriptor = (file: object) => context.register(context.obj({
    Type: "FontDescriptor", FontName: "BCDEFG+Letters", Flags: 4, FontBBox: [0, -200, 1000, 900], ItalicAngle: 0, Ascent: 900, Descent: -200,
    CapHeight: 700, StemV: 80, CharSet: PDFString.of(letters.map((letter) => `/${labelOf(letter)}`).join("")), ...file,
  } as never));
  const trueType = () => {
    const font = new TrueTypeFont(read("src/pdf/fonts/BeVietnamPro-Regular.ttf"));
    const lookup = font.characterMaps().find(({ platform }) => platform !== 1)!.lookup;
    return { font, glyphs: [0, ...letters.map((letter) => lookup(letter.charCodeAt(0)))] };
  };
  const cff = () => {
    const font = new CffFont(read("node_modules/pdfjs-dist/standard_fonts/FoxitSerif.pfb"));
    const names = font.glyphNames();
    return { font, glyphs: [0, ...letters.map((letter) => names.get(labelOf(letter))!)] };
  };
  let dict: object;
  if (kind === "TrueType") {
    const { font, glyphs } = trueType();
    const bytes = font.subset(glyphs, new Map(letters.map((letter, index) => [codeOf(letter), index + 1])));
    dict = { ...simple, Subtype: "TrueType", BaseFont: "BCDEFG+Letters", FontDescriptor: descriptor({ FontFile2: stream(bytes, { Length1: bytes.length }) }) };
  } else if (kind === "Type1C") {
    const { font, glyphs } = cff();
    const file = stream(font.subset(glyphs, { names: [".notdef", ...letters.map(labelOf)] }), { Subtype: "Type1C" });
    dict = { ...simple, Subtype: "Type1", BaseFont: "BCDEFG+Letters", Encoding: differences, FontDescriptor: descriptor({ FontFile3: file }) };
  } else if (kind === "Type1") {
    const { bytes, lengths: [Length1, Length2, Length3] } = type1(letters);
    dict = { ...simple, Subtype: "Type1", BaseFont: "BCDEFG+Bars", Encoding: differences, FontDescriptor: descriptor({ FontFile: stream(bytes, { Length1, Length2, Length3 }) }) };
  } else if (kind === "Type3") {
    const procedures = letters.map((letter, index) => [
      `g${index + 1}`, stream(`${widthOf(letter)} 0 0 0 600 600 d1 ${letter === " " ? "" : `50 0 300 ${4 * letter.charCodeAt(0)} re f`}`),
    ]);
    dict = {
      ...simple, Subtype: "Type3", FontBBox: [0, 0, 600, 600], FontMatrix: [0.001, 0, 0, 0.001, 0, 0], CharProcs: Object.fromEntries(procedures) as object,
      Encoding: { Type: "Encoding", Differences: [1, ...letters.map((_, index) => `g${index + 1}`)] }, Resources: {},
    };
  } else if (kind === "named only") {
    dict = { ...simple, Subtype: "Type1", BaseFont: "Helvetica", Encoding: { ...differences, BaseEncoding: "WinAnsiEncoding" } };
  } else {
    const isCff = kind === "Type0 CFF";
    // With a map, characters and glyphs have different numbers.
    const isMapped = kind === "Type0 TrueType with a glyph map";
    const { font, glyphs } = isCff ? cff() : trueType();
    const order = isMapped ? [0, ...glyphs.slice(1).reverse()] : glyphs;
    const file = isCff
      ? { FontFile3: stream((font as CffFont).subset(order, { cids: order.map((_, index) => index) }), { Subtype: "CIDFontType0C" }) }
      : { FontFile2: stream((font as TrueTypeFont).subset(order)) };
    const places = new Uint8Array(2 * order.length);
    letters.forEach((_, index) => { places[2 * index + 3] = letters.length - index; });
    const descendant = context.register(context.obj({
      Type: "Font", Subtype: isCff ? "CIDFontType0" : "CIDFontType2", BaseFont: "BCDEFG+Letters", DW: 1000, W: [1, widths],
      CIDSystemInfo: { Registry: PDFString.of("Adobe"), Ordering: PDFString.of("Identity"), Supplement: 0 },
      FontDescriptor: descriptor({ ...file, CIDSet: stream(new Uint8Array(8).fill(255)) }),
      ...(isCff ? {} : { CIDToGIDMap: isMapped ? stream(places) : "Identity" }),
    } as never));
    dict = { Type: "Font", Subtype: "Type0", BaseFont: "BCDEFG+Letters", Encoding: "Identity-H", DescendantFonts: [descendant], ToUnicode: texts };
  }
  return {
    ref: context.register(context.obj(dict as never)),
    encode: (text) => `<${[...text].map((letter) => codeOf(letter).toString(16).padStart(isWide ? 4 : 2, "0")).join("")}>`,
  };
}

/** Gives a page this font as F1 and this content. */
export function setContent(document: PDFDocument, pageIndex: number, font: PDFRef, content: string, resources: object = {}): void {
  const { context } = document;
  const { node } = document.getPage(pageIndex);
  node.set(PDFName.of("Resources"), context.obj({ Font: { F1: font }, ...resources } as never));
  node.set(PDFName.of("Contents"), context.register(context.flateStream(content)));
}
