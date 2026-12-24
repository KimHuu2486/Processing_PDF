// @vitest-environment node
import "../../test/canvas";

import {
  beginText, drawObject, endText, PDFDocument, PDFFont, PDFHexString, PDFName, type PDFPage, PDFString, rgb, setFontAndSize, showText, StandardFonts,
} from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { addAttachments } from "../../pdf/attachments";
import { writeBookmarks } from "../../pdf/bookmarks";
import { embedTextFont } from "../../pdf/textFont";
import { findLeaks } from "../../test/leaks";
import { popplerText, qpdfCheck, runNative, withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import { outputBytes, renderPage } from "../../test/pdfTools";
import type { RedactInput } from "./operation";
import redact from "./redact.op";

const SECRET = "Zyxwvut Nguyen";
const name = (value: string) => PDFName.of(value);
const pages = async (count = 2) => {
  const document = await PDFDocument.create({ updateMetadata: false });
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < count; index += 1) document.addPage([300, 400]).drawText(`Keep ${index + 1}`, { x: 20, y: 350, size: 14, font });
  return { document, font };
};
/** Covers the line at y = 200. */
const AREA = { pageIndex: 0, x: 40, y: 180, width: 220, height: 30 };

async function run(document: PDFDocument | Uint8Array, input: Partial<RedactInput> = {}) {
  const bytes = document instanceof Uint8Array ? document : await document.save({ updateFieldAppearances: false });
  const { output, progress } = await runOperation(redact, { file: inputFile(bytes), areas: [AREA], dpi: 100, outputName: "che.pdf", ...input });
  const result = await outputBytes(output);
  await qpdfCheck(result);
  return { result, progress, warnings: output.warnings ?? [], keys: output.warnings?.map(({ key }) => key) };
}
const write = (page: PDFPage, font: PDFFont, text = SECRET) => page.drawText(text, { x: 50, y: 200, size: 14, font });

describe.skipIf(withoutNativeTools)("redact", () => {
  it("removes text for good, keeps the rest and says what changed", async () => {
    const { document, font } = await pages();
    write(document.getPage(0), font);
    const { result, warnings, progress } = await run(document);
    expect(await findLeaks(result, [SECRET, "Zyxwvut"])).toEqual([]);
    expect((await popplerText(result)).map((text) => text.trim())).toEqual(["", "Keep 2"]);
    expect(warnings).toEqual([{ key: "redact.warning.images", params: { pages: "1" } }]);
    const image = await renderPage(result);
    expect([image.width, image.height]).toEqual([300, 400]);
    expect(image.at(150, 195)).toEqual([0, 0, 0]);
    expect(image.at(20, 300)).toEqual([255, 255, 255]);
    expect(image.boundsOf(([r, g, b]) => r + g + b < 300)!.top).toBeLessThan(50);
    expect(progress.at(-1)!.phase).not.toBe("saving");
    for (const { fraction } of progress) if (fraction !== null) expect(fraction).toBeLessThanOrEqual(1);
  });

  it("removes every way to draw text", async () => {
    const { document, font } = await pages(3);
    const [page] = document.getPages();
    const { context } = document;
    write(page, font);
    // Split between operators, overlapping, invisible, white, turned, and inside nested drawings.
    page.pushOperators(beginText(), setFontAndSize(font.name, 14));
    page.node.setFontDictionary(name(font.name), font.ref);
    page.drawText("Zyx", { x: 50, y: 200, size: 14, font });
    page.drawText("wvut", { x: 72, y: 200, size: 14, font });
    page.pushOperators(showText(font.encodeText(SECRET)), endText());
    page.drawText(SECRET, { x: 60, y: 190, size: 8, font, color: rgb(1, 1, 1) });
    page.drawText(SECRET, { x: 90, y: 195, size: 9, font, rotate: { type: "degrees", angle: 30 } as never });
    page.drawText(SECRET, { x: 50, y: 205, size: 9, font, opacity: 0 });
    const resources = { Font: { F1: font.ref } };
    const inner = context.register(context.flateStream(`BT /F1 10 Tf 5 5 Td (${SECRET}) Tj ET`, { Type: "XObject", Subtype: "Form", BBox: [0, 0, 200, 20], Resources: resources }));
    const outer = context.register(context.flateStream("q 1 0 0 1 0 0 cm /In Do Q", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 200, 20], Matrix: [1, 0, 0, 1, 50, 195], Resources: { XObject: { In: inner } } }));
    page.pushOperators(drawObject(page.node.newXObject("Fm", outer)));
    const pattern = context.register(context.flateStream(`BT /F1 10 Tf 2 2 Td (${SECRET}) Tj ET`, {
      Type: "Pattern", PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 100, 20], XStep: 100, YStep: 20, Resources: resources,
    }));
    page.node.normalizedEntries().Resources.set(name("Pattern"), context.obj({ P1: pattern }));
    const contents = page.node.normalizedEntries().Contents!;
    contents.push(context.register(context.stream(`/Pattern cs /P1 scn 50 190 200 20 re f /Span <</ActualText (${SECRET})>> BDC EMC`)));
    const { result } = await run(document);
    expect(await findLeaks(result, [SECRET, "Zyxwvut", "wvut"])).toEqual([]);
    expect((await popplerText(result))[2]).toContain("Keep 3");
  });

  it("removes copies in details, bookmarks, tags, attachments, thumbnails and private data", async () => {
    const { document, font } = await pages(3);
    const { context, catalog } = document;
    const [first, second] = document.getPages();
    write(first, font);
    document.setTitle(`Hop dong ${SECRET}`);
    const secretStream = (type: Record<string, string> = {}) => context.register(context.flateStream(`<x>${SECRET}</x>`, type));
    catalog.set(name("Metadata"), secretStream({ Type: "Metadata", Subtype: "XML" }));
    writeBookmarks(document, [
      { title: `Ho so ${SECRET}`, pageIndex: 0, children: [{ title: "Trang hai", pageIndex: 1, children: [] }] },
      { title: "Tim", pageIndex: null, uri: `https://example.com/?q=${encodeURIComponent(SECRET)}`, children: [] },
      { title: "Muc luc", pageIndex: 2, children: [] },
    ]);
    addAttachments(document, [{ name: "a.txt", data: new TextEncoder().encode(SECRET), description: SECRET }]);
    const element = context.nextRef();
    context.assign(element, context.obj({ Type: "StructElem", S: "P", ActualText: PDFString.of(SECRET), Alt: PDFHexString.fromText(SECRET), Pg: first.ref }));
    catalog.set(name("StructTreeRoot"), context.obj({ Type: "StructTreeRoot", K: element }));
    catalog.set(name("PieceInfo"), context.obj({ App: { Private: secretStream() } }));
    catalog.set(name("OpenAction"), context.obj({ S: "JavaScript", JS: PDFString.of(`app.alert("${SECRET}")`) }));
    for (const page of [first, second]) {
      page.node.set(name("Metadata"), secretStream());
      page.node.set(name("PieceInfo"), context.obj({ App: { Private: PDFString.of(SECRET) } }));
      page.node.set(name("Thumb"), context.register(context.flateStream(new Uint8Array(100), { Width: 10, Height: 10, ColorSpace: "DeviceGray", BitsPerComponent: 8, Note: PDFString.of(SECRET) })));
      page.node.set(name("AA"), context.obj({ O: { S: "JavaScript", JS: PDFString.of(SECRET) } }));
    }
    context.register(PDFString.of(`${SECRET} without a reference`));
    const { result, keys } = await run(document);
    expect(await findLeaks(result, [SECRET, "Zyxwvut"])).toEqual([]);
    expect(keys).toEqual(expect.arrayContaining(["redact.warning.bookmarks", "redact.warning.attachments"]));
    const { outputs } = await runNative(result, "qpdf", "--qdf", "--object-streams=disable", "$file", "$dir/out.pdf");
    const text = outputs.get("out.pdf")!.toString("latin1");
    expect(text).not.toMatch(/StructTreeRoot|PieceInfo|Thumb|JavaScript|EmbeddedFile|\/Metadata|\/Info/);
    expect(text.match(/\/Title/g)).toHaveLength(2);
  });

  it("removes notes, links and field values, also on pages without marks", async () => {
    const { document, font } = await pages(3);
    const { context, catalog } = document;
    const [first, second] = document.getPages();
    const appearance = () => context.register(context.flateStream(`BT /F1 12 Tf 2 5 Td (${SECRET}) Tj ET`, { Type: "XObject", Subtype: "Form", BBox: [0, 0, 200, 20], Resources: { Font: { F1: font.ref } } }));
    const place = [50, 195, 250, 215];
    const field = context.nextRef();
    const widgets = [first, second].map((page) => context.register(context.obj({ Type: "Annot", Subtype: "Widget", Rect: place, Parent: field, P: page.ref, AP: { N: appearance() } })));
    context.assign(field, context.obj({ FT: "Tx", T: PDFString.of("ten"), V: PDFString.of(SECRET), DV: PDFString.of(SECRET), RV: PDFString.of(`<b>Zyxwvut</b> Nguyen`), Kids: widgets }));
    catalog.set(name("AcroForm"), context.obj({ Fields: [field], XFA: context.register(context.flateStream(SECRET)) }));
    const note = (page: PDFPage, contents: string) => context.register(context.obj({
      Type: "Annot", Subtype: "Text", Rect: [10, 10, 30, 30], P: page.ref, Contents: PDFHexString.fromText(contents), RC: PDFString.of(`<p>${contents}</p>`), T: PDFString.of("An"),
    }));
    const link = context.register(context.obj({ Type: "Annot", Subtype: "Link", Rect: [40, 10, 60, 30], A: { S: "URI", URI: PDFString.of("https://example.com/?ten=Zyxwvut%20Nguyen") } }));
    first.node.set(name("Annots"), context.obj([widgets[0], note(first, SECRET)]));
    second.node.set(name("Annots"), context.obj([note(second, `Xem ${SECRET}`), note(second, "Ghi chu khac"), link]));
    const { result, warnings } = await run(document);
    expect(await findLeaks(result, [SECRET, "Zyxwvut", "Zyxwvut%20Nguyen"])).toEqual([]);
    expect(warnings).toContainEqual({ key: "redact.warning.notes", params: { pages: "2" } });
    expect((await runNative(result, "qpdf", "--qdf", "--object-streams=disable", "$file", "-")).stdout).toContain(PDFHexString.fromText("Ghi chu khac").asString().toLowerCase());
  });

  it.each([
    ["on two lines", { x: 50, y: 188 }],
    ["in two columns", { x: 150, y: 200 }],
  ])("finds copies of each text when one mark covers several %s", async (_, second) => {
    const { document, font } = await pages();
    const { context } = document;
    const first = document.getPage(0);
    first.drawText("Zyxwvut", { x: 50, y: 200, size: 10, font });
    // A drawing of its own: PDF.js then reports no new line between the two.
    const drawing = context.register(context.flateStream(`BT /F1 10 Tf ${second.x} ${second.y} Td (Qrstuv) Tj ET`, {
      Type: "XObject", Subtype: "Form", BBox: [0, 0, 300, 400], Resources: { Font: { F1: font.ref } },
    }));
    first.pushOperators(drawObject(first.node.newXObject("Fm", drawing)));
    const note = (text: string) => context.register(context.obj({ Type: "Annot", Subtype: "Text", Rect: [10, 10, 30, 30], Contents: PDFString.of(text) }));
    document.getPage(1).node.set(name("Annots"), context.obj([note("see Zyxwvut"), note("see Qrstuv")]));
    writeBookmarks(document, ["About Zyxwvut", "About Qrstuv", "Other"].map((title) => ({ title, pageIndex: 1, children: [] })) as never);
    const { result, keys } = await run(document);
    expect(await findLeaks(result, ["Zyxwvut", "Qrstuv"])).toEqual([]);
    expect(keys).toEqual(expect.arrayContaining(["redact.warning.bookmarks", "redact.warning.notes"]));
  });

  it("warns where the same text is still visible, and in the file name", async () => {
    const { document, font } = await pages(3);
    write(document.getPage(0), font);
    document.getPage(2).drawText(`Lap lai ${SECRET}`, { x: 20, y: 100, size: 12, font });
    const { result, warnings, keys } = await run(document, { outputName: "Zyxwvut Nguyen.pdf" });
    expect(warnings).toContainEqual({ key: "redact.warning.repeated", params: { pages: "3" } });
    expect(keys).toContain("redact.warning.file-name");
    expect((await popplerText(result))[2]).toContain(SECRET);
  });

  it("matches Vietnamese text set in an embedded font", async () => {
    const document = await PDFDocument.create();
    const font = await embedTextFont(document);
    const secret = "Trần Thị Ngọc Ánh";
    font.drawText(document.addPage([300, 400]), secret, { x: 50, y: 200, size: 14 });
    font.drawText(document.addPage([300, 400]), "Trang khác", { x: 50, y: 200, size: 14 });
    writeBookmarks(document, [{ title: `Hồ sơ ${secret.normalize("NFD")}`, pageIndex: 1, children: [] }]);
    const { result, keys } = await run(document);
    expect(await findLeaks(result, [secret, "Ngọc Ánh"])).toEqual([]);
    expect(keys).toContain("redact.warning.bookmarks");
    expect((await popplerText(result))[1].trim()).toBe("Trang khác");
  });

  it("drops earlier revisions of the file", async () => {
    const { document, font } = await pages();
    write(document.getPage(0), font);
    const original = await document.save({ useObjectStreams: false });
    const edited = await PDFDocument.load(original, { forIncrementalUpdate: true });
    edited.getPage(0).drawText("Ban moi", { x: 20, y: 20, size: 10 });
    edited.setTitle("Zyxwvut");
    const incremental = await edited.save({ useObjectStreams: false });
    expect(Buffer.from(incremental).toString("latin1").match(/%%EOF/g)!.length).toBeGreaterThan(1);
    const { result } = await run(incremental);
    expect(Buffer.from(result).toString("latin1").match(/%%EOF/g)).toHaveLength(1);
    expect(await findLeaks(result, [SECRET, "Zyxwvut"])).toEqual([]);
  });

  it.each<[Partial<RedactInput>, string]>([
    [{ areas: [] }, "redact.error.no-areas"],
    [{ areas: [{ ...AREA, width: 0 }] }, "redact.error.area"],
    [{ areas: [{ ...AREA, x: Number.NaN }] }, "redact.error.area"],
    [{ areas: [{ ...AREA, x: 900 }] }, "redact.error.area"],
    [{ areas: [{ ...AREA, pageIndex: 9 }] }, "core.error.page-missing"],
    [{ dpi: 20 }, "redact.error.settings"],
  ])("rejects %j", async (input, key) => {
    const { document } = await pages(1);
    await expect(run(document, input)).rejects.toMatchObject({ code: "invalid-input", info: { message: { key } } });
  });
});
