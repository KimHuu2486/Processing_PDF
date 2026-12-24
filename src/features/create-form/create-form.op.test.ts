// @vitest-environment node
import { degrees, PDFDocument, PDFName, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { readDataOutput } from "../../pdf/jobData";
import type { PageRotation } from "../../pdf/types";
import { formDocument } from "../../test/formPdf";
import { popplerText, qpdfCheck, withoutNativeTools } from "../../test/native";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { decodedPdf, outputBytes, renderPage, wordsOf } from "../../test/pdfTools";
import type { FormReport } from "../fill-form/operation";
import readForm from "../fill-form/read-form.op";
import resetForm from "../fill-form/reset-form.op";
import createForm from "./create-form.op";
import type { NewField } from "./operation";

const place = (y: number, width = 200, height = 24, x = 20) => ({ pageIndex: 0, x, y, width, height });
const FIELDS: NewField[] = [
  { type: "text", name: "Họ tên", label: "Họ và tên", place: place(20), value: "Nguyễn Văn Ánh", isRequired: true },
  { type: "text", name: "ghichu", place: place(60, 200, 80), isMultiline: true, maxLength: 200, fontSize: 10 },
  { type: "checkbox", name: "dongy", place: place(160, 16, 16), value: true },
  { type: "radio", name: "chon", choices: [{ label: "Có", place: place(190, 16, 16) }, { label: "Không", place: place(190, 16, 16, 60) }], value: "Không" },
  { type: "dropdown", name: "tinh", place: place(220), options: ["Hà Nội", "Huế"], allowsOther: true, value: "Huế" },
  { type: "list", name: "mon", place: place(260, 200, 60), options: ["Toán", "Lý"], allowsSeveral: true, value: ["Lý"] },
  { type: "signature", name: "ky", place: place(340, 200, 40) },
];

const plain = async () => {
  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  return document;
};
async function run(document: PDFDocument, fields: readonly NewField[] = FIELDS) {
  const { output } = await runOperation(createForm, { file: inputFile(await document.save({ updateFieldAppearances: false })), fields, outputName: "mau.pdf" });
  const bytes = await outputBytes(output);
  await qpdfCheck(bytes);
  const { output: report } = await runOperation(readForm, { file: inputFile(bytes) });
  return { bytes, output, warnings: output.warnings ?? [], report: await readDataOutput<FormReport>(report) };
}

describe.skipIf(withoutNativeTools)("create-form", () => {
  it("creates every kind of field, readable by this app and by another form reader", async () => {
    const { bytes, output, report, warnings } = await run(await plain());
    expect(warnings).toEqual([{ key: "create-form.warning.signature-field" }]);
    expect(report.fields.map(({ name, kind, value }) => [name, kind, value])).toEqual([
      ["Họ tên", "text", "Nguyễn Văn Ánh"], ["ghichu", "text", ""], ["dongy", "checkbox", true], ["chon", "radio", "1"],
      ["tinh", "dropdown", "Huế"], ["mon", "list", ["Lý"]], ["ky", "signature", null],
    ]);
    expect(report.fields[0]).toMatchObject({ label: "Họ và tên", isRequired: true });
    expect(report.fields[1]).toMatchObject({ isMultiline: true, maxLength: 200 });
    expect(report.isSigned).toBe(false);
    const form = (await openOutput(output)).getForm();
    expect(form.getTextField("Họ tên").getText()).toBe("Nguyễn Văn Ánh");
    expect(form.getCheckBox("dongy").isChecked()).toBe(true);
    expect(form.getRadioGroup("chon").getOptions()).toEqual(["Có", "Không"]);
    expect(form.getRadioGroup("chon").getSelected()).toBe("Không");
    expect(form.getOptionList("mon").getSelected()).toEqual(["Lý"]);
    expect(form.getSignature("ky")).toBeDefined();
    const text = (await popplerText(bytes))[0];
    for (const word of ["Nguyễn Văn Ánh", "Huế", "Toán", "Lý"]) expect(text).toContain(word);
    expect(await decodedPdf(bytes)).not.toContain("NeedAppearances");
  });

  it.each<PageRotation>([0, 90, 180, 270])("places fields upright on a cropped page turned by %i", async (rotation) => {
    const document = await PDFDocument.create();
    const page = document.addPage([400, 500]);
    page.setCropBox(30, 40, 300, 360);
    page.setRotation(degrees(rotation));
    const { bytes } = await run(document, [{ type: "text", name: "a", place: place(100, 120, 20, 50), value: "Chữ" }]);
    const [word] = await wordsOf(bytes);
    expect(word.text).toBe("Chữ");
    expect(word.left).toBeGreaterThanOrEqual(50);
    expect(word.right).toBeLessThan(100);
    expect(word.top).toBeGreaterThan(93);
    expect(word.bottom).toBeLessThan(127);
    const image = await renderPage(bytes);
    const isLine = ([r]: number[]) => r < 200;
    expect(isLine(image.at(110, 100))).toBe(true);
    expect(isLine(image.at(110, 119))).toBe(true);
    expect(isLine(image.at(110, 90))).toBe(false);
  });

  it("adds to an existing form and keeps it", async () => {
    const { report } = await run(await formDocument(), [{ type: "text", name: "them", place: place(400) }]);
    expect(report.fields).toHaveLength(11);
    expect(report.fields.find(({ name }) => name === "nguoi.ten")?.value).toBe("Old");
  });

  it("restores initial values when the form is reset", async () => {
    const { bytes } = await run(await plain());
    const { output } = await runOperation(resetForm, { file: inputFile(bytes), outputName: "a.pdf" });
    const { output: report } = await runOperation(readForm, { file: inputFile(await outputBytes(output)) });
    const { fields } = await readDataOutput<FormReport>(report);
    expect(fields.map(({ value }) => value)).toEqual(["Nguyễn Văn Ánh", "", true, "1", "Huế", ["Lý"], null]);
  });

  it("refuses to add to a form that exists only as XFA", async () => {
    const document = await plain();
    document.catalog.set(PDFName.of("AcroForm"), document.context.obj({ Fields: [], XFA: PDFString.of("x") }));
    await expect(run(document)).rejects.toMatchObject({ info: { message: { key: "create-form.error.xfa" } } });
  });

  const text = { type: "text", name: "a", place: place(20) } as const;
  it.each<[string, NewField[]]>([
    ["no-fields", []],
    ["name", [{ ...text, name: " " }]],
    ["name", [{ ...text, name: "a.b" }]],
    ["duplicate", [text, { ...text, name: " a " }]],
    ["duplicate", [{ ...text, name: "nguoi" }]],
    ["duplicate", [{ ...text, name: "ma" }]],
    ["area", [{ ...text, place: place(20, 2) }]],
    ["area", [{ ...text, place: place(490) }]],
    ["options", [{ type: "dropdown", name: "a", place: place(20), options: ["x", "x "] }]],
    ["options", [{ type: "radio", name: "a", choices: [{ label: "x", place: place(20) }] }]],
    ["settings", [{ ...text, fontSize: 1 }]],
    ["settings", [{ ...text, maxLength: 0 }]],
    ["value", [{ ...text, maxLength: 2, value: "abc" }]],
    ["value", [{ ...text, value: "😀" }]],
    ["value", [{ type: "dropdown", name: "a", place: place(20), options: ["x"], value: "y" }]],
  ])("rejects a wrong %s", async (key, fields) => {
    await expect(run(await formDocument(), fields)).rejects.toMatchObject({ code: "invalid-input", info: { message: { key: `create-form.error.${key}` } } });
  });
});
