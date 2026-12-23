import { expect, test } from "@playwright/test";

import { makePdf } from "../fixtures";
import { requireBinaries, validatePdf } from "./validate-pdf";

test("reports page count and the text of each page", async () => {
  const report = await validatePdf(await makePdf(3));
  expect(report.pageCount).toBe(3);
  expect(report.pages.map((text) => text.trim())).toEqual(["Trang thu 1", "Trang thu 2", "Trang thu 3"]);
});

test("rejects bytes that are not a PDF", async () => {
  await expect(validatePdf(Buffer.from("hello"))).rejects.toThrow(/%PDF/);
});

test("rejects a truncated PDF that qpdf cannot accept cleanly", async () => {
  const bytes = await makePdf(2);
  await expect(validatePdf(bytes.subarray(0, bytes.length - 200))).rejects.toThrow(/qpdf --check/);
});

test("a missing binary is fatal in CI and reported locally", () => {
  expect(() => requireBinaries(["no-such-validator"], true)).toThrow(/no-such-validator/);
  expect(requireBinaries(["no-such-validator"], false)).toContain("no-such-validator");
  expect(requireBinaries(["qpdf"], true)).toBeNull();
});
