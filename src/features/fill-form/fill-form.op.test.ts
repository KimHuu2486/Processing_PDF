// @vitest-environment node
import "../../test/canvas";

import { degrees, PDFDocument, PDFName, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { readDataOutput } from "../../pdf/jobData";
import type { FieldValue } from "../../pdf/formFields";
import { withPdfReader } from "../../pdf/render";
import { formDocument } from "../../test/formPdf";
import { popplerText, qpdfCheck, withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import { decodedPdf, outputBytes, renderPage, wordsOf } from "../../test/pdfTools";
import exportForm from "./export-form.op";
import fillForm from "./fill-form.op";
import importForm from "./import-form.op";
import type { FormReport } from "./operation";
import readForm from "./read-form.op";
import resetForm from "./reset-form.op";

const name = (value: string) => PDFName.of(value);
const outputName = "moi.pdf";
const VALUES: Record<string, FieldValue> = {
  "nguoi.ten": "Nguyễn Thị Ánh Tuyết",
  "nguoi.ghichu": "Dòng một\nĐây là một câu rất dài cần được xuống dòng trong ô",
  ma: "AB12",
  xoay: "Chữ xoay",
  dongy: true,
  gioitinh: "Nữ",
  tinh: "Đà Nẵng",
  mon: ["Toán", "Hóa"],
};

const bytesOf = (source: PDFDocument | Uint8Array) => (source instanceof Uint8Array ? source : source.save({ updateFieldAppearances: false }));
async function fill(source: PDFDocument | Uint8Array, values: Record<string, FieldValue> = VALUES) {
  const { output } = await runOperation(fillForm, { file: inputFile(await bytesOf(source)), values, outputName });
  return { bytes: await outputBytes(output), warnings: output.warnings ?? [] };
}
async function report(source: PDFDocument | Uint8Array) {
  const { output } = await runOperation(readForm, { file: inputFile(await bytesOf(source)) });
  return readDataOutput<FormReport>(output);
}
const valuesOf = async (bytes: Uint8Array) => Object.fromEntries((await report(bytes)).fields.map((field) => [field.name, field.value]));

describe("read-form", () => {
  it("lists fields with their limits and choices", async () => {
    const { status, fields } = await report(await formDocument());
    expect(status).toBe("form");
    const byName = Object.fromEntries(fields.map((field) => [field.name, field]));
    expect(Object.keys(byName)).toHaveLength(10);
    expect(byName["nguoi.ten"]).toMatchObject({ kind: "text", value: "Old", label: "Your name", canFill: true, pages: [0, 1] });
    expect(byName["nguoi.ghichu"]).toMatchObject({ isMultiline: true, value: "" });
    expect(byName.ma).toMatchObject({ maxLength: 6 });
    expect(byName.dongy).toMatchObject({ kind: "checkbox", value: false, options: [] });
    expect(byName.gioitinh.options.map(({ label }) => label)).toEqual(["Nam", "Nữ"]);
    expect(byName.tinh).toMatchObject({ kind: "dropdown", options: [{ value: "Hà Nội", label: "Hà Nội" }, { value: "Đà Nẵng", label: "Đà Nẵng" }] });
    expect(byName.mon).toMatchObject({ kind: "list", allowsSeveral: true, value: [] });
    expect(byName.khoa).toMatchObject({ canFill: false, value: "Fixed" });
    expect(byName.matkhau).toMatchObject({ canFill: false, value: null });
  });

  it("says where each field is shown, on turned and cut pages too", async () => {
    const document = await formDocument();
    const [page] = document.getPages();
    page.setCropBox(10, 20, 380, 470);
    const placesOf = async () => Object.fromEntries((await report(document)).fields.map((field) => [field.name, field.places]));
    const upright = await placesOf();
    // The cut page is 380 by 470, and borders add half a point on each side.
    expect(upright["nguoi.ten"][0]).toEqual({ pageIndex: 0, x: 9.5, y: 25.5, width: 201, height: 25 });
    expect(upright["nguoi.ten"][1]).toMatchObject({ pageIndex: 1, x: 19.5 });
    expect(upright.gioitinh.map(({ option }) => option)).toHaveLength(2);
    expect(upright.gioitinh[0].option).not.toBe(upright.gioitinh[1].option);
    page.setRotation(degrees(90));
    expect((await placesOf())["nguoi.ten"][0]).toEqual({ pageIndex: 0, x: 419.5, y: 9.5, width: 25, height: 201 });
  });

  it("leaves out places that are hidden", async () => {
    const document = await formDocument();
    const widget = document.getForm().getTextField("nguoi.ten").acroField.getWidgets()[0];
    widget.dict.set(name("F"), document.context.obj(2));
    const { fields } = await report(document);
    expect(fields.find((field) => field.name === "nguoi.ten")?.places.map(({ pageIndex }) => pageIndex)).toEqual([1]);
  });

  it("tells files without a form and XFA forms apart", async () => {
    const document = await PDFDocument.create();
    document.addPage();
    expect(await report(document)).toMatchObject({ status: "none", fields: [] });
    const xfa = await PDFDocument.create();
    xfa.addPage();
    xfa.catalog.set(name("AcroForm"), xfa.context.obj({ Fields: [], XFA: xfa.context.register(xfa.context.flateStream("<xdp/>")) }));
    const bytes = await xfa.save();
    expect(await report(bytes)).toMatchObject({ status: "unsupported", hasXfa: true });
    await expect(fill(bytes)).rejects.toMatchObject({ info: { message: { key: "fill-form.error.xfa" } } });
  });

  it("survives fields that contain themselves", async () => {
    const document = await formDocument();
    const { context } = document;
    const loop = context.nextRef();
    context.assign(loop, context.obj({ T: PDFString.of("vong"), Kids: [loop], Parent: loop }));
    document.getForm().acroForm.addField(loop);
    expect((await report(document)).fields).toHaveLength(10);
  });
});

describe.skipIf(withoutNativeTools)("fill-form", () => {
  it("shows Vietnamese values in Poppler and PDF.js", async () => {
    const { bytes, warnings } = await fill(await formDocument());
    await qpdfCheck(bytes);
    expect(warnings).toEqual([]);
    expect(await valuesOf(bytes)).toMatchObject({ ...VALUES, gioitinh: "1", "nguoi.ghichu": (VALUES["nguoi.ghichu"] as string).replace("\n", "\r"), khoa: "Fixed" });
    const [first, second] = await popplerText(bytes);
    const flat = first.replace(/\s+/g, " ");
    for (const text of ["Nguyễn Thị Ánh Tuyết", "Dòng một", "Đây là một câu rất dài", "Đà Nẵng", "Toán", "Fixed"]) expect(flat).toContain(text);
    expect(second).toContain("Nguyễn Thị Ánh Tuyết");
    // PDF.js draws the stored appearances on its canvas.
    const dark = await withPdfReader(inputFile(bytes), (reader) => reader.render(1, { scale: 1 }, async (canvas) => {
      const { data } = canvas.getContext("2d")!.getImageData(22, 40, 150, 16);
      return data.filter((value, index) => index % 4 === 0 && value < 100).length;
    }));
    expect(dark).toBeGreaterThan(100);
  });

  it("keeps text inside its box, one letter per comb cell and turned with its field", async () => {
    const { bytes } = await fill(await formDocument());
    const words = await wordsOf(bytes);
    const image = await renderPage(bytes);
    const inside = (left: number, top: number, right: number, bottom: number) =>
      words.filter((word) => word.left >= left - 1 && word.right <= right + 1 && word.top >= top - 4 && word.bottom <= bottom + 4).map(({ text }) => text);
    expect(inside(20, 80, 220, 160).join(" ")).toContain("Đây là một câu rất dài");
    expect(inside(20, 36, 220, 60).join(" ")).toBe("Nguyễn Thị Ánh Tuyết");
    // Cells are 20 points wide: four are used and two are empty.
    const isDark = ([r, g, b]: number[]) => r + g + b < 380;
    const inkIn = (left: number, right: number, top: number, bottom: number) => {
      let ink = 0;
      for (let y = top; y < bottom; y += 1) for (let x = left; x < right; x += 1) if (isDark(image.at(x, y))) ink += 1;
      return ink;
    };
    for (const cell of [0, 1, 2, 3]) expect(inkIn(22 + cell * 20, 38 + cell * 20, 183, 197)).toBeGreaterThan(3);
    expect(inkIn(104, 138, 183, 197)).toBe(0);
    expect(inkIn(318, 338, 60, 198)).toBeGreaterThan(20);
  });

  it("shrinks text that would be cut off", async () => {
    const long = "Trường Đại học Khoa học Tự nhiên, Đại học Quốc gia Hà Nội";
    const { bytes } = await fill(await formDocument(), { "nguoi.ten": long, "nguoi.ghichu": `${long}\n`.repeat(12) });
    const words = await wordsOf(bytes);
    expect(words.filter(({ text }) => text === "Nội")).toHaveLength(13);
    const line = words.filter(({ top, bottom }) => top > 34 && bottom < 62);
    expect(Math.max(...line.map(({ right }) => right))).toBeLessThan(220);
    expect(Math.max(...words.filter(({ text, top }) => text === "Nội" && top > 70).map(({ bottom }) => bottom))).toBeLessThan(162);
  });

  it("ticks one box and clears it again", async () => {
    const { bytes } = await fill(await formDocument());
    const { bytes: cleared } = await fill(bytes, { dongy: false, gioitinh: "Nam", mon: [], tinh: "" });
    expect(await valuesOf(cleared)).toMatchObject({ dongy: false, gioitinh: "0", mon: [], tinh: "" });
    const form = (await PDFDocument.load(cleared)).getForm();
    expect(form.getCheckBox("dongy").isChecked()).toBe(false);
    expect(form.getRadioGroup("gioitinh").getSelected()).toBe("Nam");
  });

  it("draws boxes that store no drawing", async () => {
    const document = await formDocument();
    const box = document.getForm().getCheckBox("dongy").acroField.getWidgets()[0].dict;
    box.delete(name("AP"));
    const { bytes } = await fill(await document.save({ updateFieldAppearances: false }), { dongy: true });
    const image = await renderPage(bytes);
    let ink = 0;
    for (let y = 226; y < 238; y += 1) for (let x = 22; x < 34; x += 1) if (image.at(x, y)[0] < 128) ink += 1;
    expect(ink).toBeGreaterThan(5);
  });

  it("does not leave the old value in the file, nor ask viewers to redraw", async () => {
    const document = await formDocument();
    const form = document.getForm().acroForm.dict;
    form.set(name("NeedAppearances"), document.context.obj(true));
    form.set(name("XFA"), document.context.register(document.context.flateStream("<value>Old</value>")));
    const { bytes, warnings } = await fill(document, { "nguoi.ten": "Mới" });
    const text = await decodedPdf(bytes);
    expect(text).not.toMatch(/NeedAppearances|XFA|<value>|\(Old\)/);
    expect(warnings.map(({ key }) => key)).toContain("fill-form.warning.xfa");
    expect((await popplerText(bytes))[0]).toContain("Fixed");
  });

  it("never runs scripts, and says which fields need them", async () => {
    const document = await formDocument();
    const { context } = document;
    const form = document.getForm();
    const script = (key: string) => context.obj({ [key]: { S: "JavaScript", JS: PDFString.of("event.value = 1") } });
    form.getTextField("ma").acroField.dict.set(name("AA"), script("F"));
    form.getTextField("xoay").acroField.dict.set(name("AA"), script("C"));
    const { bytes, warnings } = await fill(document, { ma: "12" });
    expect(warnings).toEqual([
      { key: "fill-form.warning.calculated", params: { fields: "xoay" } },
      { key: "fill-form.warning.scripts", params: { fields: "ma" } },
    ]);
    expect(await valuesOf(bytes)).toMatchObject({ ma: "12", xoay: "" });
  });

  it("warns that a signature ends, and drops rights tied to the old file", async () => {
    const document = await formDocument();
    const { context } = document;
    const signature = context.register(context.obj({ FT: "Sig", T: PDFString.of("ky"), V: { Type: "Sig", Contents: PDFString.of("x") } }));
    document.getForm().acroForm.addField(signature);
    document.catalog.set(name("Perms"), context.obj({ UR3: { Type: "Sig" } }));
    const { bytes, warnings } = await fill(document, { ma: "1" });
    expect(warnings.map(({ key }) => key)).toEqual(["fill-form.warning.signature"]);
    expect(await decodedPdf(bytes)).not.toContain("/UR3");
  });

  it.each<[Record<string, FieldValue>, string]>([
    [{}, "no-values"],
    [{ khong: "x" }, "unknown-field"],
    [{ khoa: "x" }, "read-only"],
    [{ matkhau: "x" }, "unsupported"],
    [{ ma: "1234567" }, "too-long"],
    [{ tinh: "Huế" }, "choice"],
    [{ gioitinh: "X" }, "choice"],
    [{ dongy: "co" }, "choice"],
    [{ mon: ["Văn"] }, "choice"],
    [{ "nguoi.ten": "An 😀" }, "characters"],
  ])("rejects %j", async (values, key) => {
    await expect(fill(await formDocument(), values)).rejects.toMatchObject({ code: "invalid-input", info: { message: { key: `fill-form.error.${key}` } } });
  });
});

describe.skipIf(withoutNativeTools)("form data", () => {
  it.each(["json", "xfdf", "csv"] as const)("moves values to another copy through %s", async (format) => {
    const { bytes } = await fill(await formDocument());
    const { output } = await runOperation(exportForm, { file: inputFile(bytes, "a.pdf"), format });
    expect(output.files[0].name).toBe(`a_form.${format}`);
    expect(output.warnings).toEqual([{ key: "fill-form.warning.passwords", params: { fields: "matkhau" } }]);
    const data = inputFile(await outputBytes(output), `a.${format}`);
    const { output: imported } = await runOperation(importForm, { file: inputFile(await (await formDocument()).save()), data, outputName });
    expect(imported.warnings).toEqual([{ key: "fill-form.warning.skipped", params: { fields: "khoa" } }]);
    expect(await valuesOf(await outputBytes(imported))).toEqual(await valuesOf(bytes));
  });

  it("writes the names of radio buttons rather than their numbers", async () => {
    const { bytes } = await fill(await formDocument());
    const { output } = await runOperation(exportForm, { file: inputFile(bytes), format: "csv" });
    expect(await output.files[0].blob.text()).toContain("gioitinh,Nữ\r\n");
  });

  it("reports names and values that do not fit", async () => {
    const file = inputFile(await (await formDocument()).save());
    const data = (text: string) => inputFile(text, "d.json");
    const { output } = await runOperation(importForm, { file, data: data('{"ma": "1", "tinh": "Huế", "la": "x"}'), outputName });
    expect(output.warnings).toEqual([
      { key: "fill-form.warning.unknown-fields", params: { fields: "la" } },
      { key: "fill-form.warning.skipped", params: { fields: "tinh" } },
    ]);
    await expect(runOperation(importForm, { file, data: data('{"la": "x"}'), outputName })).rejects.toMatchObject({ info: { message: { key: "fill-form.error.no-match" } } });
    await expect(runOperation(importForm, { file, data: data("<!DOCTYPE x><xfdf/>"), outputName })).rejects.toMatchObject({ info: { message: { key: "fill-form.error.data-format" } } });
  });
});

describe.skipIf(withoutNativeTools)("reset-form", () => {
  it("restores the defaults and empties the rest", async () => {
    const { bytes } = await fill(await formDocument());
    const { output } = await runOperation(resetForm, { file: inputFile(bytes), outputName });
    const result = await outputBytes(output);
    expect(await valuesOf(result)).toMatchObject({ "nguoi.ten": "Mac dinh", "nguoi.ghichu": "", ma: "", dongy: false, gioitinh: null, tinh: "", mon: [] });
    const text = (await popplerText(result)).join(" ");
    expect(text).toContain("Mac dinh");
    expect(text).not.toMatch(/Tuyết|Đà Nẵng|Dòng một/);
  });

  it("resets only the chosen fields", async () => {
    const { bytes } = await fill(await formDocument());
    const { output } = await runOperation(resetForm, { file: inputFile(bytes), names: ["ma"], outputName });
    expect(await valuesOf(await outputBytes(output))).toMatchObject({ ma: "", dongy: true });
  });
});
