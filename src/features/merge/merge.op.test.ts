import { describe, expect, it } from "vitest";

import { inputFile, openOutput, pdfInput, runOperation } from "../../test/operation";
import { OWNER_PASSWORD_PDF } from "../../test/pdfFixtures";
import merge from "./merge.op";

describe("merge operation", () => {
  it("joins every page in source order into one named PDF", async () => {
    const { output } = await runOperation(merge, {
      files: [await pdfInput([[100, 200], [110, 210]]), await pdfInput([[300, 400]])],
      outputName: "ket-qua.pdf",
    });
    expect(output.files).toHaveLength(1);
    expect(output.files[0]).toMatchObject({ name: "ket-qua.pdf", mimeType: "application/pdf" });
    expect(output.files[0].blob).toBeInstanceOf(Blob);
    const pages = (await openOutput(output)).getPages();
    expect(pages.map((page) => page.getSize())).toEqual([
      { width: 100, height: 200 },
      { width: 110, height: 210 },
      { width: 300, height: 400 },
    ]);
  });

  it("reports page progress first and saving last", async () => {
    const { progress } = await runOperation(merge, {
      files: [await pdfInput([[100, 100]]), await pdfInput([[100, 100]])],
      outputName: "a.pdf",
    });
    expect(progress).toEqual([
      expect.objectContaining({ phase: "processing", fraction: 0.5 }),
      expect.objectContaining({ phase: "processing", fraction: 1 }),
      { phase: "saving", fraction: null },
    ]);
  });

  it("needs two files", async () => {
    await expect(
      runOperation(merge, { files: [await pdfInput([[100, 100]])], outputName: "a.pdf" }),
    ).rejects.toMatchObject({ info: { message: { key: "merge.error.too-few" } } });
  });

  it.each([
    ["corrupt-pdf", new Uint8Array([1, 2, 3, 4])],
    ["encrypted-pdf", OWNER_PASSWORD_PDF],
  ])("names the file behind a %s error", async (code, bytes) => {
    const files = [await pdfInput([[100, 100]]), inputFile(bytes, "loi.pdf")];
    await expect(runOperation(merge, { files, outputName: "a.pdf" })).rejects.toMatchObject({
      code,
      info: { file: "loi.pdf" },
    });
  });
});
