// @vitest-environment node
import "../../test/canvas";

import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFStream } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { CffFont } from "../../pdf/cffSubset";
import { CharacterMap, writeUnicodeMap } from "../../pdf/cmap";
import { decodeStream } from "../../pdf/streams";
import { TrueTypeFont } from "../../pdf/trueTypeSubset";
import { Type1Font } from "../../pdf/type1Subset";
import { blockDifference, popplerRender, popplerText, qpdfCheck, withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import { outputBytes } from "../../test/pdfTools";
import { embedSubsetFont, FONT_KINDS, type FontKind, setContent, type SubsetFont, widthOf } from "../../test/subsetFonts";
import redact from "./redact.op";

const SECRET = "Zyxwvut Quamber";
/** Shares many letters with the secret, in another order. */
const KEPT = "Total amount due";
const name = (value: string) => PDFName.of(value);
const lettersOf = (text: string) => [...new Set(text)];

async function twoPages(kind: FontKind) {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.addPage([300, 400]);
  document.addPage([300, 400]);
  const font = embedSubsetFont(document, kind, SECRET + KEPT);
  setContent(document, 0, font.ref, line(font, SECRET));
  return { document, font };
}
const line = (font: SubsetFont, text: string, x = 50, y = 200) => `BT /F1 14 Tf ${x} ${y} Td ${font.encode(text)} Tj ET`;

async function run(document: PDFDocument) {
  const before = await document.save({ updateFieldAppearances: false });
  const areas = [{ pageIndex: 0, x: 30, y: 170, width: 260, height: 40 }];
  const { output } = await runOperation(redact, { file: inputFile(before), areas, dpi: 100, outputName: "che.pdf" });
  const after = await outputBytes(output);
  await qpdfCheck(after);
  return { before, after, warnings: output.warnings ?? [] };
}

/** Everything the fonts of a file tell about its letters. */
async function readFonts(bytes: Uint8Array) {
  const { context } = await PDFDocument.load(bytes);
  const found = { texts: [] as string[], widths: [] as number[], names: [] as string[], glyphs: [] as number[], keys: [] as string[] };
  const get = (dict: PDFDict, key: string) => context.lookup(dict.get(name(key)));
  const read = (stream: unknown) => decodeStream(context, stream as PDFStream).bytes;
  for (const [, object] of context.enumerateIndirectObjects()) {
    if (object instanceof PDFRawStream) found.keys.push(...object.dict.keys().map(String));
    if (!(object instanceof PDFDict)) continue;
    found.keys.push(...object.keys().map(String));
    const map = get(object, "ToUnicode");
    if (map instanceof PDFStream) {
      const texts = new CharacterMap(read(map));
      for (let code = 0; code < 65536; code += 1) found.texts.push(...(texts.textOf(code) ?? []));
    }
    for (const key of ["Widths", "W"]) {
      const pending = [get(object, key)];
      for (let item = pending.pop(); item; item = pending.pop()) {
        if (item instanceof PDFArray) pending.push(...item.asArray().map((value) => context.lookup(value)));
        else if (item instanceof PDFNumber && item.asNumber() > 400) found.widths.push(item.asNumber());
      }
    }
    const encoding = get(object, "Encoding");
    const differences = encoding instanceof PDFDict ? get(encoding, "Differences") : undefined;
    if (differences instanceof PDFArray) found.names.push(...differences.asArray().filter((item) => item instanceof PDFName).map(String));
    const procedures = get(object, "CharProcs");
    if (procedures instanceof PDFDict) found.glyphs.push(procedures.keys().length + 1);
    const [first, second, third] = ["FontFile", "FontFile2", "FontFile3"].map((key) => get(object, key));
    if (first) found.glyphs.push([...new Set([...SECRET + KEPT])].filter((letter) => new Type1Font(read(first)).has(letter === " " ? "space" : letter)).length + 1);
    if (second) found.glyphs.push(new TrueTypeFont(read(second)).glyphCount);
    if (third) found.glyphs.push(new CffFont(read(third)).glyphCount);
  }
  return found;
}

async function expectKeptPage({ before, after }: { before: Uint8Array; after: Uint8Array }, page = 1) {
  expect((await popplerText(after))[page]).toBe((await popplerText(before))[page]);
  const [old, now] = [(await popplerRender(before, 144))[page], (await popplerRender(after, 144))[page]];
  expect(blockDifference(old, now, 4)).toBeLessThan(1);
}

describe.skipIf(withoutNativeTools)("fonts of kept pages", () => {
  it.each(FONT_KINDS)("know nothing of removed letters or of their order: %s", async (kind) => {
    const { document, font } = await twoPages(kind);
    setContent(document, 1, font.ref, line(font, KEPT));
    const result = await run(document);
    expect((await popplerText(result.before))[1]).toContain(KEPT);
    const { texts, widths, names, glyphs, keys } = await readFonts(result.after);
    const letters = lettersOf(KEPT);
    // Numbered by the kept page alone.
    expect(texts).toEqual(letters);
    expect(widths.sort()).toEqual(letters.map(widthOf).sort());
    if (kind !== "named only") expect(glyphs).toEqual([letters.length + 1]);
    if (["Type1", "Type1C", "Type3", "named only"].includes(kind)) expect(names).toHaveLength(letters.length);
    for (const key of ["/CIDSet", "/CharSet"]) expect(keys).not.toContain(key);
    expect(result.warnings).toEqual([{ key: "redact.warning.images", params: { pages: "1" } }]);
    await expectKeptPage(result);
  });

  it("are cleaned wherever a page uses them", async () => {
    const { document, font } = await twoPages("Type0 TrueType");
    const { context } = document;
    const resources = { Font: { F1: font.ref } };
    const drawing = (text: string, entries: object) => context.register(context.flateStream(line(font, text, 2, 5), { BBox: [0, 0, 200, 20], ...entries } as never));
    const form = { Type: "XObject", Subtype: "Form" };
    // The inner form has no resources of its own.
    const inner = drawing("due", form);
    const outer = context.register(context.flateStream("q 1 0 0 1 5 0 cm /In Do Q", { ...form, BBox: [0, 0, 200, 20], Resources: { ...resources, XObject: { In: inner } } } as never));
    const pattern = drawing("Tat", { Type: "Pattern", PatternType: 1, PaintType: 1, TilingType: 1, XStep: 200, YStep: 20, Resources: resources });
    setContent(document, 1, font.ref, "q 1 0 0 1 50 300 cm /Out Do Q /Pattern cs /P1 scn 0 100 200 20 re f", { XObject: { Out: outer }, Pattern: { P1: pattern } });
    const stamp = context.obj({ Type: "Annot", Subtype: "Stamp", Rect: [50, 60, 250, 80], F: 4, AP: { N: drawing("mount", { ...form, Resources: resources }) } });
    document.getPage(1).node.set(name("Annots"), context.obj([context.register(stamp)]));
    document.catalog.set(name("AcroForm"), context.obj({ Fields: [], DR: resources }));
    const result = await run(document);
    const { texts, widths, glyphs } = await readFonts(result.after);
    expect(texts.sort()).toEqual(lettersOf("dueTatmount").sort());
    expect(widths).toHaveLength(9);
    expect(glyphs).toEqual([10]);
    await expectKeptPage(result);
  });

  it.each(["Type3", "Type0 TrueType"] as const)("may hold an icon that stands for no letter: %s", async (kind) => {
    const { document, font } = await twoPages(kind);
    setContent(document, 1, font.ref, line(font, KEPT));
    const { context } = document;
    const codes = [...new Set(SECRET + KEPT)].map((letter, index) => [index + 1, letter] as const).filter(([, letter]) => letter !== "m");
    const map = writeUnicodeMap(new Map(codes), kind === "Type3" ? 1 : 2);
    context.lookup(font.ref, PDFDict).set(name("ToUnicode"), context.register(context.flateStream(map)));
    const { after, warnings } = await run(document);
    expect(warnings).toEqual([{ key: "redact.warning.images", params: { pages: "1" } }]);
    // The old number of the icon must not come back as a letter.
    expect((await popplerText(after))[1].trim()).toBe("Total a\ufffdount due");
  });

  it("keep ligatures searchable if only their name says what they are", async () => {
    const { document, font } = await twoPages("Type3");
    const dict = document.context.lookup(font.ref, PDFDict);
    const names = [...new Set(SECRET + KEPT)].map((letter) => (letter === "m" ? "fi" : letter === " " ? "space" : letter));
    const glyphs = dict.lookup(name("CharProcs"), PDFDict);
    dict.set(name("CharProcs"), document.context.obj(Object.fromEntries(names.map((label, index) => [label, glyphs.get(name(`g${index + 1}`))])) as never));
    dict.set(name("Encoding"), document.context.obj({ Type: "Encoding", Differences: [1, ...names] }));
    dict.delete(name("ToUnicode"));
    setContent(document, 1, font.ref, line(font, KEPT));
    const { before, after } = await run(document);
    expect((await popplerText(before))[1].trim()).toBe("Total afiount due");
    expect((await popplerText(after))[1].trim()).toBe("Total afiount due");
  });

  it("make a page an image if they cannot be cleaned with certainty", async () => {
    const { document, font } = await twoPages("Type1C");
    setContent(document, 1, font.ref, line(font, KEPT));
    const { context } = document;
    const descriptor = context.lookup(context.lookup(font.ref, PDFDict).get(name("FontDescriptor")), PDFDict);
    const file = context.lookup(descriptor.get(name("FontFile3")), PDFStream);
    const broken = decodeStream(context, file).bytes.slice();
    broken.fill(0xff, broken.length >> 1);
    descriptor.set(name("FontFile3"), context.register(context.flateStream(broken, { Subtype: "Type1C" })));
    const { after, warnings } = await run(document);
    expect(warnings).toContainEqual({ key: "redact.warning.linked-pages", params: { pages: "2" } });
    expect(await popplerText(after)).toEqual(["\f", "\f"].map(() => expect.stringMatching(/^\s*$/)));
    expect((await readFonts(after)).texts).toEqual([]);
  });
});
