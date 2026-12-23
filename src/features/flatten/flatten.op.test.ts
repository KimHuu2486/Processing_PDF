// @vitest-environment node
import { PDFDocument, PDFHexString, PDFName, type PDFPage, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { formDocument } from "../../test/formPdf";
import { blockDifference, popplerRender, popplerText, qpdfCheck, withoutNativeTools } from "../../test/native";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { decodedPdf, outputBytes } from "../../test/pdfTools";
import { addLink } from "../../test/richPdf";
import fillForm from "../fill-form/fill-form.op";
import flatten from "./flatten.op";
import type { FlattenInput } from "./operation";

const name = (value: string) => PDFName.of(value);

async function run(source: PDFDocument | Uint8Array, choice: Partial<FlattenInput> = {}) {
  const bytes = source instanceof Uint8Array ? source : await source.save({ updateFieldAppearances: false });
  const { output } = await runOperation(flatten, { file: inputFile(bytes), fields: true, annotations: false, outputName: "phang.pdf", ...choice });
  const result = await outputBytes(output);
  await qpdfCheck(result);
  return { bytes, result, document: await openOutput(output), warnings: output.warnings ?? [] };
}

function addNote(document: PDFDocument, page: PDFPage, entries: Record<string, unknown>, content = "1 0 0 rg 0 0 20 20 re f") {
  const { context } = document;
  const appearance = context.register(context.flateStream(content, { BBox: [0, 0, 20, 20] }));
  const note = context.obj({ Type: "Annot", Subtype: "Square", Rect: [300, 100, 340, 140], AP: { N: appearance }, ...entries } as never);
  page.node.addAnnot(context.register(note));
  return note;
}

describe.skipIf(withoutNativeTools)("flatten", () => {
  it("looks the same afterwards and has no fields left", async () => {
    const { output } = await runOperation(fillForm, {
      file: inputFile(await (await formDocument()).save({ updateFieldAppearances: false })), outputName: "a.pdf",
      values: { "nguoi.ten": "Nguyễn Thị Ánh Tuyết", dongy: true, gioitinh: "Nữ", xoay: "Chữ xoay", mon: ["Lý"] },
    });
    const { bytes, result, document, warnings } = await run(await outputBytes(output));
    expect(warnings).toEqual([]);
    const [before, after] = [await popplerRender(bytes), await popplerRender(result)];
    before.forEach((image, index) => expect(blockDifference(image, after[index])).toBeLessThan(6));
    expect(document.catalog.has(name("AcroForm"))).toBe(false);
    expect(await decodedPdf(result)).not.toMatch(/\/Widget|\/AcroForm/);
    expect((await popplerText(result))[1]).toContain("Nguyễn Thị Ánh Tuyết");
  });

  it("draws values that the file stores without a picture", async () => {
    const document = await formDocument();
    const form = document.getForm();
    form.getTextField("khoa").acroField.dict.set(name("V"), PDFHexString.fromText("Đã khóa"));
    form.acroForm.dict.set(name("NeedAppearances"), document.context.obj(true));
    const { result } = await run(document);
    expect((await popplerText(result))[0]).toContain("Đã khóa");
  });

  it("leaves hidden fields out", async () => {
    const document = await formDocument();
    const field = document.getForm().getTextField("khoa");
    field.acroField.getWidgets()[0].dict.set(name("F"), document.context.obj(2));
    expect((await popplerText((await run(document)).result))[0]).not.toContain("Fixed");
  });

  it("flattens notes without touching fields, links or attached files", async () => {
    const document = await formDocument();
    const [page, second] = document.getPages();
    const note = addNote(document, page, { Contents: PDFString.of("Remember") });
    addNote(document, page, { Subtype: "Popup", Parent: document.context.getObjectRef(note), Rect: [0, 0, 5, 5] });
    addNote(document, page, { Subtype: "FileAttachment", Rect: [200, 10, 210, 20] });
    addNote(document, second, { AP: {}, Subtype: "Highlight" });
    addLink(page, second);
    const { result, document: flat, warnings } = await run(document, { fields: false, annotations: true });
    expect(warnings).toEqual([
      { key: "flatten.warning.undrawn-notes", params: { pages: "2" } },
      { key: "flatten.warning.note-texts", params: { pages: "1" } },
      { key: "flatten.warning.media", params: { pages: "1" } },
    ]);
    const text = await decodedPdf(result);
    expect(text).not.toMatch(/\/Square|\/Popup|Remember/);
    expect(text).toMatch(/\/Link/);
    expect(text).toMatch(/\/FileAttachment/);
    expect(text).toMatch(/\/Highlight/);
    expect(flat.getForm().getFields()).toHaveLength(10);
    const [image] = await popplerRender(result);
    const at = (x: number, y: number) => [...image.data.slice((y * image.width + x) * 4, (y * image.width + x) * 4 + 3)];
    expect(at(320, 380)).toEqual([255, 0, 0]);
    expect(at(345, 380)).toEqual([255, 255, 255]);
  });

  it("keeps the place when the page content changed the scale and never restored it", async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([400, 500]);
    page.node.set(name("Contents"), document.context.register(document.context.stream("q 0.5 0 0 0.5 0 0 cm 0 0 10 10 re W n")));
    addNote(document, page, {});
    const { result } = await run(document, { annotations: true });
    const [image] = await popplerRender(result);
    expect([...image.data.slice((380 * 400 + 320) * 4, (380 * 400 + 320) * 4 + 3)]).toEqual([255, 0, 0]);
  });

  it("rejects a job without an effect", async () => {
    const document = await PDFDocument.create();
    document.addPage();
    const bytes = await document.save();
    await expect(run(bytes, { fields: false })).rejects.toMatchObject({ info: { message: { key: "flatten.error.nothing-chosen" } } });
    await expect(run(bytes, { annotations: true })).rejects.toMatchObject({ info: { message: { key: "flatten.error.nothing-found" } } });
  });
});
