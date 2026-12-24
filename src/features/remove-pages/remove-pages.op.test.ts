// @vitest-environment node
import { PDFDocument, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { attachmentPdf } from "../../../e2e/fixtures";
import { inputFile, runOperation } from "../../test/operation";
import { decodedPdf, inspectPdf, listedAttachments, outputBytes } from "../../test/pdfTools";
import { addLink, documentOf, fileOf, plainPages } from "../../test/richPdf";
import removePages from "./remove-pages.op";

const outputName = "con-lai.pdf";

describe("remove pages", () => {
  it("removes pages from the bytes, even when another page links to them", async () => {
    const document = await documentOf(plainPages(4));
    addLink(document.getPage(0), document.getPage(2));
    const { output } = await runOperation(removePages, { file: await fileOf(document), pageIndices: [2, 2], outputName });
    const bytes = await outputBytes(output);
    expect((await inspectPdf(bytes)).pages).toEqual(["P1", "P2", "P4"]);
    const decoded = await decodedPdf(bytes);
    expect(decoded).toContain("(P4)");
    expect(decoded).not.toContain("(P3)");
    expect(output.warnings).toEqual([{ key: "core.copy.link-target-removed", params: { pages: "1" } }]);
  });

  it("keeps attachments, because the document stays the same one", async () => {
    const { bytes, attachments } = await attachmentPdf();
    const document = await PDFDocument.load(bytes);
    document.addPage([100, 100]);
    const { output } = await runOperation(removePages, { file: inputFile(await document.save()), pageIndices: [1], outputName });
    const listed = await listedAttachments(await outputBytes(output));
    expect(listed).toContain(`${attachments.length} embedded files`);
    expect(listed).toContain("Báo cáo quý 4.csv");
    expect(output.warnings).toEqual([]);
  });

  it("drops a file attached to a removed page and does not copy those on kept pages", async () => {
    const document = await documentOf(plainPages(2));
    const { context } = document;
    for (const [index, page] of document.getPages().entries()) {
      const spec = context.obj({ Type: "Filespec", F: PDFString.of(`f${index}.txt`), EF: { F: context.register(context.stream(`FILE-${index}`)) } });
      page.node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "FileAttachment", Rect: [0, 0, 9, 9], FS: spec })));
    }
    const { output } = await runOperation(removePages, { file: await fileOf(document), pageIndices: [1], outputName });
    const decoded = await decodedPdf(await outputBytes(output));
    expect(decoded.match(/FILE-0/g)).toHaveLength(1);
    expect(decoded).not.toContain("FILE-1");
    expect(decoded).not.toContain("/EmbeddedFiles");
    expect(output.warnings).toEqual([]);
  });

  it("refuses to remove every page or none", async () => {
    const file = await fileOf(await documentOf(plainPages(2)));
    await expect(runOperation(removePages, { file, pageIndices: [1, 0], outputName })).rejects.toMatchObject({
      info: { message: { key: "remove-pages.error.all" } },
    });
    await expect(runOperation(removePages, { file, pageIndices: [], outputName })).rejects.toMatchObject({
      info: { message: { key: "remove-pages.error.empty" } },
    });
  });
});
