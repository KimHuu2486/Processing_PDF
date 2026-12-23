import { PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { inputFile, openOutput, pdfInput, runOperation } from "../../test/operation";
import split from "./split.op";

const outputName = "pages.pdf";

describe("split operation", () => {
  it("extracts an inclusive one-based page range", async () => {
    const { output, progress } = await runOperation(split, {
      file: await pdfInput([[100, 200], [110, 210], [120, 220], [130, 230]]),
      range: { start: 2, end: 3 },
      outputName,
    });
    expect((await openOutput(output)).getPages().map((page) => page.getSize())).toEqual([
      { width: 110, height: 210 },
      { width: 120, height: 220 },
    ]);
    expect(progress.at(0)).toMatchObject({ phase: "processing", fraction: 0.5 });
    expect(output.warnings).toEqual([]);
  });

  it("rejects a range outside the document", async () => {
    await expect(
      runOperation(split, { file: await pdfInput([[100, 100]]), range: { start: 1, end: 2 }, outputName }),
    ).rejects.toMatchObject({ info: { message: { key: "core.error.page-range" } } });
  });

  it("tells which result page lost a link", async () => {
    const document = await PDFDocument.create();
    const pages = [0, 1, 2].map(() => document.addPage([100, 100]));
    pages[2].node.set(
      PDFName.of("Annots"),
      document.context.obj([
        { Type: "Annot", Subtype: "Link", Rect: [0, 0, 9, 9], Dest: [pages[0].ref, "Fit"] },
      ]),
    );
    const { output } = await runOperation(split, {
      file: inputFile(await document.save()),
      range: { start: 2, end: 3 },
      outputName,
    });
    expect(output.warnings).toEqual([{ key: "core.copy.link-target-removed", params: { pages: "2" } }]);
  });
});
