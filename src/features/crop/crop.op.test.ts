import { describe, expect, it } from "vitest";

import { openOutput, pdfInput, runOperation } from "../../test/operation";
import crop from "./crop.op";

const outputName = "cropped.pdf";

describe("crop operation", () => {
  it("maps a visual crop onto CropBox for rotations 0, 90, 180 and 270", async () => {
    const file = await pdfInput([[200, 300], [200, 300], [200, 300], [200, 300]], {
      rotations: [0, 90, 180, 270],
    });
    const { output } = await runOperation(crop, {
      file,
      pageIndices: [0, 1, 2, 3],
      crop: { left: 0.1, top: 0.2, right: 0.3, bottom: 0.1 },
      outputName,
    });
    const pdf = await openOutput(output);
    const expected = [
      { x: 20, y: 30, width: 120, height: 210 },
      { x: 40, y: 30, width: 140, height: 180 },
      { x: 60, y: 60, width: 120, height: 210 },
      { x: 20, y: 90, width: 140, height: 180 },
    ];
    pdf.getPages().forEach((page, index) => {
      const box = page.getCropBox();
      for (const side of ["x", "y", "width", "height"] as const) {
        expect(box[side]).toBeCloseTo(expected[index][side]);
      }
      expect(page.getMediaBox()).toEqual({ x: 0, y: 0, width: 200, height: 300 });
    });
  });

  it("names every page that would become too small", async () => {
    const file = await pdfInput([[600, 600], [60, 600], [600, 600], [600, 50]]);
    await expect(
      runOperation(crop, {
        file,
        pageIndices: [0, 1, 2, 3],
        crop: { left: 0.25, top: 0.2, right: 0.25, bottom: 0.2 },
        outputName,
      }),
    ).rejects.toMatchObject({
      code: "invalid-input",
      info: { message: { key: "crop.error.pages-too-small", params: { pages: "2, 4" } } },
    });
  });

  it("shortens a long list of small pages", async () => {
    const file = await pdfInput(Array.from({ length: 12 }, () => [40, 40] as [number, number]));
    await expect(
      runOperation(crop, {
        file,
        pageIndices: Array.from({ length: 12 }, (_, index) => index),
        crop: { left: 0.25, top: 0, right: 0, bottom: 0 },
        outputName,
      }),
    ).rejects.toMatchObject({ info: { message: { params: { pages: "1, 2, 3, 4, 5, 6, 7, 8, 9, 10…" } } } });
  });

  it("rejects a page that does not exist", async () => {
    await expect(
      runOperation(crop, {
        file: await pdfInput([[200, 200]]),
        pageIndices: [1],
        crop: { left: 0, top: 0, right: 0, bottom: 0 },
        outputName,
      }),
    ).rejects.toMatchObject({ info: { message: { key: "core.error.page-missing", params: { page: 2 } } } });
  });
});
