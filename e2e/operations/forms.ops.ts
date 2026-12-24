// Forms in real browsers: create, fill, move values and flatten.
import { writeFile } from "node:fs/promises";

import { PDFDocument } from "@cantoo/pdf-lib";

import { popplerText } from "../../src/test/native";
import { validatePdf } from "../support/validate-pdf";
import { expect, test } from "./operations";

test("creates, fills, exports, imports, resets and flattens a form", async ({ operations }) => {
  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  await operations.addFile("goc.pdf", await document.save());
  const place = (y: number, width = 200, height = 24) => ({ pageIndex: 0, x: 20, y, width, height });
  const created = await operations.run("create-form", {
    file: { $file: "goc.pdf" }, outputName: "mau.pdf",
    fields: [
      { type: "text", name: "ten", place: place(20) },
      { type: "text", name: "ghichu", place: place(60, 200, 60), isMultiline: true },
      { type: "checkbox", name: "dongy", place: place(140, 16, 16) },
      { type: "dropdown", name: "tinh", place: place(180), options: ["Hà Nội", "Huế"] },
    ],
  });
  await operations.addFile("mau.pdf", created.files[0].bytes);
  const values = { ten: "Nguyễn Thị Ánh", ghichu: "Dòng một\nDòng hai", dongy: true, tinh: "Huế" };
  const filled = await operations.run("fill-form", { file: { $file: "mau.pdf" }, values, outputName: "dien.pdf" });
  if (process.env.KEEP_FORM) await writeFile(process.env.KEEP_FORM, filled.files[0].bytes);
  expect((await popplerText(filled.files[0].bytes))[0]).toContain("Nguyễn Thị Ánh");
  await operations.addFile("dien.pdf", filled.files[0].bytes);

  const data = await operations.run("export-form", { file: { $file: "dien.pdf" }, format: "xfdf" });
  await operations.addFile("d.xfdf", data.files[0].bytes);
  const imported = await operations.run("import-form", { file: { $file: "mau.pdf" }, data: { $file: "d.xfdf" }, outputName: "nhap.pdf" });
  expect((await popplerText(imported.files[0].bytes))[0]).toContain("Dòng hai");
  const reset = await operations.run("reset-form", { file: { $file: "dien.pdf" }, outputName: "trong.pdf" });
  expect((await popplerText(reset.files[0].bytes))[0].trim()).toBe("");

  const flat = await operations.run("flatten", { file: { $file: "dien.pdf" }, fields: true, annotations: false, outputName: "phang.pdf" });
  expect((await validatePdf(flat.files[0].bytes)).pages[0]).toContain("Huế");
  expect((await PDFDocument.load(flat.files[0].bytes)).getForm().getFields()).toEqual([]);
});
