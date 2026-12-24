// @vitest-environment node
import "../../test/canvas";

import { PDFDocument, PDFHexString, PDFName, type PDFRef, PDFString, StandardFonts } from "@cantoo/pdf-lib";
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";

import { writeBookmarks } from "../../pdf/bookmarks";
import { writeUnicodeMap } from "../../pdf/cmap";
import { removedText } from "../../pdf/quotedText";
import { findLeaks } from "../../test/leaks";
import { popplerText, qpdfCheck, runNative, withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import { outputBytes } from "../../test/pdfTools";
import { setContent } from "../../test/subsetFonts";
import { checkRedaction } from "./checkRedaction";
import redact from "./redact.op";

const SECRET = "Zyxwvut Quamber";
const PARTS = [SECRET, "Zyxwvut", "Quamber"];
const name = (value: string) => PDFName.of(value);
const show = (text: string, x = 50, y = 200) => `BT /F1 14 Tf ${x} ${y} Td (${text}) Tj ET\n`;

/** The first page shows the text to remove, the others a line of their own. */
async function pages(count = 2, secret = SECRET, options: { font?: (document: PDFDocument) => PDFRef } = {}) {
  const document = await PDFDocument.create({ updateMetadata: false });
  const font = options.font?.(document) ?? (await document.embedFont(StandardFonts.Helvetica)).ref;
  for (let index = 0; index < count; index += 1) {
    document.addPage([300, 400]);
    setContent(document, index, font, show(`Keep ${index + 1}`, 20, 350) + (index === 0 ? show(secret) : ""));
  }
  const { context } = document;
  const form = (content: string, entries: object = {}) => context.register(context.flateStream(content, {
    Type: "XObject", Subtype: "Form", BBox: [0, 0, 200, 20], Resources: { Font: { F1: font } }, ...entries,
  } as never));
  return { document, context, font, form };
}

async function run(source: PDFDocument | Uint8Array) {
  const bytes = source instanceof Uint8Array ? source : await source.save({ updateFieldAppearances: false, useObjectStreams: false });
  const areas = [{ pageIndex: 0, x: 40, y: 180, width: 220, height: 30 }];
  const { output } = await runOperation(redact, { file: inputFile(bytes), areas, dpi: 100, outputName: "che.pdf" });
  const result = await outputBytes(output);
  await qpdfCheck(result);
  const warnings = Object.fromEntries((output.warnings ?? []).map(({ key, params }) => [key.replace("redact.warning.", ""), params?.pages ?? true]));
  return { result, warnings, texts: (await popplerText(result)).map((text) => text.trim()) };
}

describe.skipIf(withoutNativeTools)("copies of removed text out of sight", () => {
  it("disappear with the drawing of a hidden note, and are reported in a field that stays visible", async () => {
    const { document, context, form } = await pages(3);
    const annotation = (entries: object) => context.register(context.obj({ Type: "Annot", Rect: [50, 60, 250, 80], AP: { N: form(show(SECRET, 2, 5)) }, ...entries } as never));
    const field = annotation({ Subtype: "Widget", FT: "Tx", T: PDFString.of("n"), V: PDFString.of(SECRET) });
    document.getPage(1).node.set(name("Annots"), context.obj([field]));
    document.catalog.set(name("AcroForm"), context.obj({ Fields: [field] }));
    // Only the drawing holds the text.
    document.getPage(2).node.set(name("Annots"), context.obj([annotation({ Subtype: "Stamp", F: 2 })]));
    const { result, warnings, texts } = await run(document);
    expect(warnings).toEqual({ images: "1", repeated: "2", notes: "3", fields: "2" });
    expect(texts[1]).toContain(SECRET);
    const { outputs } = await runNative(result, "qpdf", "$file", "--pages", "$file", "3", "--", "$dir/third.pdf");
    expect(await findLeaks(outputs.get("third.pdf")!, PARTS)).toEqual([]);
  });

  it.each<[string, (setup: Awaited<ReturnType<typeof pages>>) => void]>([
    ["a comment", ({ document, font }) => setContent(document, 1, font, `% ${SECRET}\n${show("Keep 2")}`)],
    ["a comment in a drawing", ({ document, font, form }) => setContent(document, 1, font, "/Fm Do", { XObject: { Fm: form(`% ${SECRET}\n`) } })],
    ["the name of a drawing", ({ document, font, form }) => setContent(document, 1, font, "/ZyxwvutQuamber Do", { XObject: { ZyxwvutQuamber: form("") } })],
    ["the name of a tag", ({ document, font }) => setContent(document, 1, font, `/ZyxwvutQuamber BMC ${show("Keep 2")} EMC`)],
    ["entries of a tag", ({ document, font }) => setContent(document, 1, font, `/Artifact <</Contents (${SECRET})>> BDC EMC`)],
    ["the name of a color", ({ document, context, font }) => setContent(document, 1, font, `/C1 cs 1 scn ${show("Keep 2")}`, {
      ColorSpace: { C1: ["Separation", "ZyxwvutQuamber", "DeviceGray", context.obj({ FunctionType: 2, Domain: [0, 1], C0: [1], C1: [0], N: 1 })] },
    })],
  ])("make a page an image: %s", async (_, change) => {
    const setup = await pages();
    change(setup);
    const { result, warnings } = await run(setup.document);
    expect(warnings).toEqual({ images: "1", "linked-pages": "2" });
    expect(await findLeaks(result, PARTS)).toEqual([]);
  });

  it("disappear from page labels, destinations and the names of layers", async () => {
    const { document, context, font } = await pages();
    const layer = context.register(context.obj({ Type: "OCG", Name: PDFString.of(SECRET) }));
    setContent(document, 1, font, `/OC /MC0 BDC ${show("Keep 2")} EMC`, { Properties: { MC0: layer } });
    document.catalog.set(name("OCProperties"), context.obj({ OCGs: [layer], D: { Order: [layer] } }));
    document.catalog.set(name("PageLabels"), context.obj({ Nums: [0, { P: PDFString.of(SECRET) }] }));
    const goal = context.obj([document.getPage(1).ref, "Fit"]);
    document.catalog.set(name("Names"), context.obj({ Dests: { Names: [PDFString.of(SECRET), goal] } }));
    document.catalog.set(name("Dests"), context.obj({ ZyxwvutQuamber: goal }));
    const { result, texts } = await run(document);
    expect(await findLeaks(result, PARTS)).toEqual([]);
    expect(texts[1]).toBe("Keep 2");
  });

  it("disappear with an older copy of an object that only some programs see", async () => {
    const { document } = await pages();
    const bytes = Buffer.from(await document.save({ useObjectStreams: false })).toString("latin1");
    const number = document.getPage(1).node.get(name("Contents"))!.toString().split(" ")[0];
    const content = show(`Stale ${SECRET}`);
    const table = bytes.lastIndexOf("xref\n0");
    // The table of the file does not mention this copy.
    const stale = `${number} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`;
    const changed = bytes.slice(0, table) + stale + bytes.slice(table).replace(/startxref\n\d+/, `startxref\n${table + stale.length}`);
    expect((await popplerText(Buffer.from(changed, "latin1")))[1]).toContain("Keep 2");
    const { result, warnings } = await run(new Uint8Array(Buffer.from(changed, "latin1")));
    expect(warnings).toEqual({ images: "1", "linked-pages": "2" });
    expect(await findLeaks(result, [...PARTS, "Stale"])).toEqual([]);
  });
});

describe.skipIf(withoutNativeTools)("bookmarks", () => {
  const withBookmarks = async (secret: string, titles: string[], options?: Parameters<typeof pages>[2]) => {
    const { document } = await pages(2, secret, options);
    writeBookmarks(document, titles.map((title) => ({ title, pageIndex: 1, children: [] })));
    return run(document);
  };

  it.each([
    ["a name out of a longer line", "Client: Quam Bao", "Contract Quam Bao", {}],
    ["a name of two letters", "Ly", "Contract Ly", { "short-text": true }],
    ["a number of two digits", "42", "Fine of 42", { "short-text": true }],
  ])("lose %s", async (_, secret, title, more) => {
    const { result, warnings } = await withBookmarks(secret, [title, "Other"]);
    expect(warnings).toEqual({ images: "1", bookmarks: true, ...more });
    const { stdout } = await runNative(result, "qpdf", "--json", "--json-key=outlines", "$file");
    expect(stdout).toContain("Other");
    expect(stdout).not.toContain(title);
  });

  it("are reported if they share a single name with the removed text", async () => {
    const { warnings } = await withBookmarks("Client: Quam Bao Tran", ["Meeting with Tran"]);
    expect(warnings).toEqual({ images: "1", "similar-bookmarks": true });
  });

  it("cannot be compared if the letters have no meaning, and the user is told", async () => {
    const font = (document: PDFDocument) => {
      const { context } = document;
      const map = new Map(Array.from({ length: 95 }, (_, index) => [32 + index, String.fromCharCode(0xf020 + index)]));
      return context.register(context.obj({
        Type: "Font", Subtype: "Type1", BaseFont: "Helvetica", ToUnicode: context.register(context.flateStream(writeUnicodeMap(map, 1))),
      }));
    };
    const { warnings } = await withBookmarks(SECRET, ["Other"], { font });
    expect(warnings).toEqual({ images: "1", "no-text": "1" });
  });
});

describe.skipIf(withoutNativeTools)("a picture of a marked page on another page", () => {
  const picture = () => {
    const canvas = createCanvas(300, 400);
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 300, 400);
    context.fillStyle = "#aa0000";
    context.fillRect(50, 190, 100, 12);
    return new Uint8Array(canvas.toBuffer("image/png"));
  };
  const FULL = "q 300 0 0 400 0 0 cm /Im Do Q\n";
  it.each([
    ["is reported if it is visible", FULL, { "same-picture": "2" }],
    ["makes it an image if something covers it", `${FULL}1 g 0 0 300 400 re f`, { "linked-pages": "2" }],
    ["makes it an image if it is transparent", `/G gs ${FULL}`, { "linked-pages": "2" }],
    ["makes it an image if it is too small to see", "q 0.5 0 0 0.5 290 5 cm /Im Do Q", { "linked-pages": "2" }],
  ])("%s", async (_, content, expected) => {
    const { document, font } = await pages(2, "");
    const image = (await document.embedPng(picture())).ref;
    setContent(document, 0, font, FULL, { XObject: { Im: image } });
    setContent(document, 1, font, content, { XObject: { Im: image }, ExtGState: { G: { ca: 0, CA: 0 } } });
    expect((await run(document)).warnings).toEqual({ images: "1", "no-text": "1", ...expected });
  });

  it("counts if two scans share the shapes of their letters", async () => {
    const { document, context, font } = await pages(2, "");
    const shapes = context.register(context.stream("SHAPES-OF-LETTERS"));
    for (const index of [0, 1]) {
      const scan = context.register(context.stream(new Uint8Array(4 + index), {
        Type: "XObject", Subtype: "Image", Width: 8, Height: 8, ColorSpace: "DeviceGray", BitsPerComponent: 1, Filter: "JBIG2Decode", DecodeParms: { JBIG2Globals: shapes },
      }));
      setContent(document, index, font, FULL, { XObject: { Im: scan } });
    }
    const { result, warnings } = await run(document);
    expect(warnings).toEqual({ images: "1", "linked-pages": "2", "no-text": "1" });
    expect(await findLeaks(result, ["SHAPES-OF-LETTERS"])).toEqual([]);
  });
});

describe("the final check", () => {
  const check = async (change: (setup: Awaited<ReturnType<typeof pages>>) => void) => {
    const setup = await pages(1, "Other");
    change(setup);
    const bytes = await setup.document.save({ updateFieldAppearances: false });
    const loaded = await PDFDocument.load(bytes, { updateMetadata: false });
    delete loaded.context.trailerInfo.Info;
    const file = inputFile(await loaded.save({ updateFieldAppearances: false }));
    const context = { signal: new AbortController().signal, progress: () => undefined };
    return checkRedaction(file, { pageCount: 1, images: new Map(), removed: removedText([SECRET]) }, context);
  };
  it("accepts a clean file", async () => { await expect(check(() => undefined)).resolves.toBeUndefined(); });
  it.each<[string, string, (setup: Awaited<ReturnType<typeof pages>>) => void]>([
    ["compressed content", "a stream", ({ document, font }) => setContent(document, 0, font, `% ${SECRET}\n`)],
    ["the data of a font", "a stream", ({ document, context }) => {
      const file = context.register(context.flateStream(`Copyright ${SECRET}`));
      const descriptor = context.obj({ Type: "FontDescriptor", FontName: "F", FontFile2: file });
      setContent(document, 0, context.register(context.obj({ Type: "Font", Subtype: "TrueType", BaseFont: "F", FontDescriptor: descriptor })), show("Keep"));
    }],
    ["a text object", "a text that repeats", ({ document }) => document.getPage(0).node.set(name("Note"), PDFHexString.fromText(SECRET))],
  ])("refuses a file with the removed text in %s", async (_, reason, change) => {
    await expect(check(change)).rejects.toThrow(reason);
  });
});
