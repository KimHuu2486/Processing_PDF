// @vitest-environment node
import { PDFDocument, PDFHexString, PDFName, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { attachmentPdf, formPdf } from "../../../e2e/fixtures";
import { safeAttachmentName } from "../../pdf/attachments";
import type { InputFile } from "../../platform/job";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { inspectPdf, listedAttachments, outputBytes, qpdfJson } from "../../test/pdfTools";
import { documentOf, fileOf, plainPages } from "../../test/richPdf";
import addAttachments from "./add-attachments.op";
import extractAttachments from "./extract-attachments.op";

const outputName = "kem.pdf";
const attached = (name: string, content: string | Uint8Array, type = ""): InputFile => ({
  id: name, name, blob: new Blob([content as BlobPart], { type }),
});

describe("extract attachments", () => {
  it("returns exact bytes under safe names", async () => {
    const { bytes, attachments } = await attachmentPdf();
    const { output } = await runOperation(extractAttachments, { file: inputFile(bytes) });
    const expected = new Map(attachments.map(({ name, data }) => [name === "../x" ? "x" : name, data]));
    expect(output.files.map(({ name }) => name).sort()).toEqual([...expected.keys()].sort());
    for (const [index, { name, mimeType }] of output.files.entries()) {
      expect(Buffer.from(await outputBytes(output, index)).equals(expected.get(name)!), name).toBe(true);
      // Never a type that a browser would open as a page.
      expect(mimeType).toBe("application/octet-stream");
    }
  });

  it("finds files attached to a page as a note, once", async () => {
    const document = await documentOf(plainPages(1));
    const { context } = document;
    const stream = context.register(context.flateStream("dữ liệu"));
    const spec = context.register(context.obj({ Type: "Filespec", F: PDFHexString.fromText("C:\\tmp\\a.txt"), EF: { F: stream } }));
    document.getPage(0).node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "FileAttachment", Rect: [0, 0, 9, 9], FS: spec })));
    document.catalog.set(PDFName.of("Names"), context.obj({ EmbeddedFiles: { Names: [PDFString.of("a"), spec] } }));
    const { output } = await runOperation(extractAttachments, { file: await fileOf(document) });
    expect(output.files.map(({ name }) => name)).toEqual(["a.txt"]);
  });

  it("explains when there is nothing to extract", async () => {
    await expect(runOperation(extractAttachments, { file: await fileOf(await documentOf(plainPages(1))) })).rejects.toMatchObject({
      code: "invalid-input", info: { message: { key: "attachments.error.none" } },
    });
  });

  it.each([
    ["../../etc/passwd", "passwd"],
    ["C:\\Windows\\a.EXE", "a.exe"],
    ["CON.txt", "tep.txt"],
    ["bao\u202Efdp.exe", "baofdp.exe"],
    ["a\u0000b.txt", "ab.txt"],
    ["", "tep"],
    ["..", "tep"],
    ["Báo cáo: quý/4?.csv", "4-.csv"],
    [".htaccess", ".htaccess"],
  ])("makes %j safe", (raw, expected) => {
    expect(safeAttachmentName(raw, "tep")).toBe(expected);
  });
});

describe("add attachments", () => {
  it("adds files next to existing ones in a sorted tree", async () => {
    const { bytes, attachments } = await attachmentPdf();
    const { output } = await runOperation(addAttachments, {
      file: inputFile(bytes),
      attachments: [attached("zz.txt", "z"), attached("Ảnh đẹp.json", "{\"a\":1}", "application/json"), attached("ghi-chu.txt", "mới")],
      outputName,
    });
    const result = await outputBytes(output);
    await inspectPdf(result);
    const listed = await listedAttachments(result);
    expect(listed).toContain(`${attachments.length + 3} embedded files`);
    expect(listed).toContain("Ảnh đẹp.json");
    expect(listed).toContain("ghi-chu (2).txt");
    // qpdf looks names up by binary search, so an unsorted tree would lose some.
    expect(Object.keys((await qpdfJson(result, "attachments")).attachments as object)).toHaveLength(attachments.length + 3);
    const back = await runOperation(extractAttachments, { file: inputFile(result) });
    const index = back.output.files.findIndex(({ name }) => name === "ghi-chu (2).txt");
    expect(new TextDecoder().decode(await outputBytes(back.output, index))).toBe("mới");
  });

  it("changes nothing else", async () => {
    const { bytes, names } = await formPdf();
    const { output } = await runOperation(addAttachments, { file: inputFile(bytes), attachments: [attached("rong.txt", "")], outputName });
    expect((await openOutput(output)).getForm().getFields()).toHaveLength(Object.keys(names).length);
    expect(await listedAttachments(await outputBytes(output))).toContain("rong.txt");
  });

  it("keeps many names in order", async () => {
    const document = await PDFDocument.create();
    document.addPage();
    const many = Array.from({ length: 60 }, (_, index) => attached(`${(index * 37) % 60}-ệ${index % 7}.txt`, String(index)));
    const { output } = await runOperation(addAttachments, { file: await fileOf(document), attachments: many, outputName });
    const result = await outputBytes(output);
    await inspectPdf(result);
    expect(Object.keys((await qpdfJson(result, "attachments")).attachments as object)).toHaveLength(60);
  });

  it("needs at least one file", async () => {
    await expect(runOperation(addAttachments, { file: await fileOf(await documentOf(plainPages(1))), attachments: [], outputName })).rejects.toMatchObject({
      info: { message: { key: "attachments.error.empty" } },
    });
  });
});
