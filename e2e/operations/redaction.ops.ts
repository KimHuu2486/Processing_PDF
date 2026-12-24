// Redaction in real browsers: canvas pixels, encoders and the check of the result.
import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";

import { findLeaks } from "../../src/test/leaks";
import { validatePdf } from "../support/validate-pdf";
import { expect, test } from "./operations";

test("removes marked text and keeps the other page", async ({ operations }) => {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  document.setTitle("Zyxwvut");
  document.addPage([300, 400]).drawText("Zyxwvut Nguyen", { x: 50, y: 200, size: 14, font });
  document.addPage([300, 400]).drawText("Trang hai", { x: 50, y: 200, size: 14, font });
  await operations.addFile("goc.pdf", await document.save());
  const { files, warnings } = await operations.run("redact", {
    file: { $file: "goc.pdf" }, areas: [{ pageIndex: 0, x: 40, y: 180, width: 220, height: 30 }], outputName: "che.pdf",
  });
  expect(warnings.map(({ key }) => key)).toEqual(["redact.warning.images"]);
  expect(await findLeaks(files[0].bytes, ["Zyxwvut"])).toEqual([]);
  expect((await validatePdf(files[0].bytes)).pages[1]).toContain("Trang hai");
});
