// @vitest-environment node
import { PDFHexString, PDFName, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { activeContentPdf, formPdf, metadataPdf } from "../../../e2e/fixtures";
import type { DocumentDetails } from "../../pdf/metadata";
import { exifSegment } from "../../test/exif";
import { twoColorImage } from "../../test/images.node";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { decodedPdf, inspectPdf, outputBytes, renderPage } from "../../test/pdfTools";
import { documentOf, fileOf, plainPages } from "../../test/richPdf";
import clearMetadata from "./clear-metadata.op";
import editMetadata from "./edit-metadata.op";
import readMetadata from "./read-metadata.op";

const outputName = "tt.pdf";
const read = async (file: ReturnType<typeof inputFile>) => {
  const { output } = await runOperation(readMetadata, { file });
  expect(output.files[0].mimeType).toBe("application/json");
  return JSON.parse(new TextDecoder().decode(await outputBytes(output))) as DocumentDetails;
};

describe("read metadata", () => {
  it("lists details, extra entries and facts about the file", async () => {
    const { bytes, title, custom } = await metadataPdf();
    const details = await read(inputFile(bytes, "a.pdf"));
    expect(details).toMatchObject({
      title, author: "Nguyễn Văn Á", custom: [custom], pageCount: 1, fileSize: bytes.length,
      pageSizes: [{ width: 420, height: 595, count: 1 }], hasForm: false,
    });
    expect(details.pdfVersion).toMatch(/^1\.\d$/);
  });

  it("reads dates with time zones and ignores broken ones", async () => {
    const document = await documentOf([{ rotation: 90 }, {}, {}]);
    const info = document.context.obj({ CreationDate: PDFString.of("D:20240229103000+07'00'"), ModDate: PDFString.of("yesterday") });
    document.context.trailerInfo.Info = document.context.register(info);
    const details = await read(await fileOf(document));
    expect(details.creationDate).toBe("2024-02-29T03:30:00.000Z");
    expect(details.modificationDate).toBeUndefined();
    expect(details.pageSizes).toEqual([{ width: 300, height: 400, count: 2 }, { width: 400, height: 300, count: 1 }]);
  });

  it("uses details that only the newer format holds", async () => {
    const document = await documentOf(plainPages(1));
    const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" pdf:Producer="Máy &amp; quét"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">Hồ sơ &lt;1&gt;</rdf:li></rdf:Alt></dc:title><dc:creator><rdf:Seq><rdf:li>An</rdf:li><rdf:li>Bình</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta>`;
    document.catalog.set(PDFName.of("Metadata"), document.context.register(document.context.stream(new TextEncoder().encode(xmp), { Type: "Metadata", Subtype: "XML" })));
    expect(await read(await fileOf(document))).toMatchObject({ title: "Hồ sơ <1>", author: "An, Bình", producer: "Máy & quét" });
  });
});

describe("edit metadata", () => {
  it("writes both places consistently and removes the old values from the bytes", async () => {
    const { bytes, title, custom, xmpToken } = await metadataPdf();
    const { output } = await runOperation(editMetadata, {
      file: inputFile(bytes),
      details: { title: "Hợp đồng <số 1> & phụ lục", author: "", keywords: "thuê nhà, 2026" },
      outputName,
    });
    const result = await outputBytes(output);
    const { info } = await inspectPdf(result);
    expect(info).toMatch(/^Title:\s+Hợp đồng <số 1> & phụ lục$/m);
    expect(info).not.toMatch(/^Author:/m);
    const decoded = await decodedPdf(result);
    const xmp = Buffer.from(/<x:xmpmeta[\s\S]*<\/x:xmpmeta>/.exec(decoded)![0], "latin1").toString("utf8");
    expect(xmp).toContain("Hợp đồng &lt;số 1&gt; &amp; phụ lục");
    expect(xmp).toContain("<rdf:li>thuê nhà</rdf:li>");
    expect(xmp).not.toContain("dc:creator");
    expect(decoded).not.toContain(xmpToken);
    for (const gone of [title, "Nguyễn Văn Á"]) expect(decoded.toLowerCase()).not.toContain(Buffer.from(gone, "utf16le").swap16().toString("hex"));
    expect((await read(inputFile(result))).custom).toEqual([custom]);
    expect(output.warnings).toEqual([{ key: "metadata.warning.extra-details" }]);
  });

  it("keeps details that are not mentioned and the pages, form and bookmarks", async () => {
    const { bytes, names } = await formPdf();
    const first = await runOperation(editMetadata, { file: inputFile(bytes), details: { title: "Một" }, outputName });
    const second = await runOperation(editMetadata, { file: inputFile(await outputBytes(first.output)), details: { subject: "Hai" }, outputName });
    expect(await read(inputFile(await outputBytes(second.output)))).toMatchObject({ title: "Một", subject: "Hai", hasForm: true });
    expect((await openOutput(second.output)).getForm().getFields()).toHaveLength(Object.keys(names).length);
    expect(second.output.warnings).toEqual([]);
  });

  it("rejects no change and control characters", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    await expect(runOperation(editMetadata, { file, details: {}, outputName })).rejects.toMatchObject({ info: { message: { key: "metadata.error.no-change" } } });
    await expect(runOperation(editMetadata, { file, details: { title: "a\u0000b" }, outputName })).rejects.toMatchObject({ info: { message: { key: "metadata.error.characters" } } });
  });
});

describe("clear metadata", () => {
  it("removes every trace of the details from the bytes", async () => {
    const { bytes, title, custom, xmpToken } = await metadataPdf();
    const before = await decodedPdf(bytes);
    const hex = (text: string) => Buffer.from(text, "utf16le").swap16().toString("hex");
    const secrets = [hex(title), hex("Nguyễn Văn Á"), hex(custom.value), custom.key, xmpToken];
    secrets.forEach((secret) => expect(before).toContain(secret));
    const { output } = await runOperation(clearMetadata, { file: inputFile(bytes), outputName });
    const result = await outputBytes(output);
    const after = await decodedPdf(result);
    secrets.forEach((secret) => expect(after).not.toContain(secret));
    expect(after).not.toMatch(/\/(Producer|Creator|ModDate|CreationDate|Metadata)\b/);
    expect((await inspectPdf(result)).pages[0]).toBe("F07");
  });

  it("removes earlier versions of the details", async () => {
    const { bytes, historyToken } = await activeContentPdf();
    expect(Buffer.from(bytes).toString("latin1")).toContain(historyToken);
    const { output } = await runOperation(clearMetadata, { file: inputFile(bytes), outputName });
    expect(await decodedPdf(await outputBytes(output))).not.toContain(historyToken);
  });

  it("clears pages and photos too, without changing how they look", async () => {
    const document = await documentOf(plainPages(1));
    const { context } = document;
    const jpeg = new Uint8Array(await twoColorImage(40, 40, "jpeg").blob.arrayBuffer());
    const comment = new TextEncoder().encode("GPS-SECRET");
    const tagged = new Uint8Array(await new Blob([jpeg.slice(0, 2), exifSegment(1), new Uint8Array([0xff, 0xfe, 0, comment.length + 2]), comment, jpeg.slice(2)]).arrayBuffer());
    const image = await document.embedJpg(tagged);
    const page = document.getPage(0);
    page.drawImage(image, { x: 100, y: 100, width: 100, height: 100 });
    page.node.set(PDFName.of("PieceInfo"), context.obj({ App: { LastModified: PDFString.of("D:2020"), Private: PDFHexString.fromText("riêng tư") } }));
    page.node.set(PDFName.of("Metadata"), context.register(context.stream("PAGE-XMP", { Type: "Metadata", Subtype: "XML" })));
    const file = await fileOf(document);
    const before = await outputBytes({ files: [{ name: "", mimeType: "", blob: file.blob }] });
    expect(Buffer.from(before).toString("latin1")).toContain("GPS-SECRET");
    const { output } = await runOperation(clearMetadata, { file, outputName });
    const after = await outputBytes(output);
    const raw = Buffer.from(after).toString("latin1") + (await decodedPdf(after));
    for (const gone of ["GPS-SECRET", "Exif", "PAGE-XMP", "PieceInfo"]) expect(raw).not.toContain(gone);
    const [a, b] = [await renderPage(before), await renderPage(after)];
    for (const [x, y] of [[110, 250], [190, 250], [5, 5]]) expect(b.at(x, y)).toEqual(a.at(x, y));
  });

  it("says that comments still name their authors", async () => {
    const document = await documentOf(plainPages(1));
    document.getPage(0).node.addAnnot(document.context.register(document.context.obj({
      Type: "Annot", Subtype: "Text", Rect: [0, 0, 20, 20], T: PDFHexString.fromText("Trần Bình"), Contents: PDFString.of("x"),
    })));
    const { output } = await runOperation(clearMetadata, { file: await fileOf(document), outputName });
    expect(output.warnings).toEqual([{ key: "metadata.warning.comment-authors" }]);
  });
});
