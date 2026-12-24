// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CffFont } from "./cffSubset";
import { CharacterMap, writeUnicodeMap } from "./cmap";
import { FontReader, UnsafeFontError } from "./fontBytes";
import { isMeaningfulName, nameToText } from "./glyphNames";
import { TrueTypeFont } from "./trueTypeSubset";

const read = (path: string) => new Uint8Array(readFileSync(path));
const vietnam = () => new TrueTypeFont(read("src/pdf/fonts/BeVietnamPro-Regular.ttf"));
const serif = () => new CffFont(read("node_modules/pdfjs-dist/standard_fonts/FoxitSerif.pfb"));

/** Top edge, largest width and most points of any glyph, as the file states them. */
function limitsOf(bytes: Uint8Array) {
  const file = new FontReader(bytes);
  const table = (tag: string) => {
    for (let entry = 12; ; entry += 16) if (String.fromCharCode(...file.slice(entry, entry + 4)) === tag) return file.u32(entry + 8);
  };
  return [file.i16(table("head") + 42), file.u16(table("hhea") + 10), file.u16(table("maxp") + 6)];
}

describe("reduced fonts", () => {
  it("keep composed glyphs with their parts", () => {
    const font = vietnam();
    const find = (text: string) => font.characterMaps().find(({ platform }) => platform === 3)!.lookup(text.codePointAt(0)!);
    const reduced = new TrueTypeFont(font.subset([0, find("ế"), find("A")], new Map([[1, 1], [2, 2]])));
    expect(reduced.glyphCount).toBeGreaterThanOrEqual(3);
    expect(reduced.glyphCount).toBeLessThan(8);
    for (const { lookup } of reduced.characterMaps()) expect([lookup(3), lookup(0xf003)]).toEqual([0, 0]);
  });

  it("do not tell how large the glyphs were that are gone", () => {
    const font = vietnam();
    const { lookup } = font.characterMaps().find(({ platform }) => platform === 3)!;
    const [small, large] = ["i", "iWỐ"].map((letters) => font.subset([0, ...[...letters].map((letter) => lookup(letter.codePointAt(0)!))]));
    expect(limitsOf(large)).not.toEqual(limitsOf(small));
    expect(limitsOf(new TrueTypeFont(large).subset([0, 1]))).toEqual(limitsOf(small));
  });

  it("have only the names given to them", () => {
    const font = serif();
    const names = font.glyphNames();
    const reduced = new CffFont(font.subset([0, names.get("Q")!, names.get("a")!], { names: [".notdef", "Q", "kept2"] }));
    expect([...reduced.glyphNames().keys()]).toEqual([".notdef", "Q", "kept2"]);
    const wide = new CffFont(font.subset([0, names.get("Q")!], { cids: [0, 7] }));
    expect([wide.isCid, wide.glyphOfCid(7), wide.glyphOfCid(1)]).toEqual([true, 1, 0]);
  });

  it("are refused if the data is damaged", () => {
    const bytes = read("src/pdf/fonts/BeVietnamPro-Regular.ttf");
    expect(() => new TrueTypeFont(bytes.subarray(0, 5000)).subset([0, 40])).toThrow(UnsafeFontError);
    expect(() => new CffFont(bytes)).toThrow(UnsafeFontError);
  });
});

describe("character maps", () => {
  it("are read back as written", () => {
    const texts = new Map([[1, "A"], [2, "ffi"], [300, "\u{1f600}"]]);
    const map = new CharacterMap(new TextEncoder().encode(writeUnicodeMap(texts, 2)));
    expect([1, 2, 300, 3].map((code) => map.textOf(code))).toEqual(["A", "ffi", "\u{1f600}", undefined]);
  });

  it("are read with ranges and lists", () => {
    const map = new CharacterMap(new TextEncoder().encode("1 beginbfrange <01> <03> <0041> endbfrange 1 beginbfrange <05> <06> [<0058> <00590059>] endbfrange"));
    expect([1, 3, 4, 5, 6].map((code) => map.textOf(code))).toEqual(["A", "C", undefined, "X", "YY"]);
  });
});

describe("glyph names", () => {
  it.each([["A", "A"], ["ecircumflexacute", "ế"], ["uni1EA5", "ấ"], ["a.sc", "a"], ["g12", undefined]])("%s", (label, text) =>
    expect(nameToText(label)).toBe(text));
  it("made up by counting do not count as names", () => {
    expect(["g12", "G01", "cid00012", "ab"].filter(isMeaningfulName)).toEqual([]);
    expect(["Q", "circlecopyrt", "uni1EA5"].every(isMeaningfulName)).toBe(true);
  });
});
