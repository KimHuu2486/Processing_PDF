// @vitest-environment node
import { concatTransformationMatrix, drawObject, PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { renderPage } from "../test/pdfTools";
import { isBlue, isRed, twoColorImage } from "../test/images.node";
import { embedStampImage } from "./stampImage";
import { exifSegment } from "../test/exif";

/** Where a viewer that honours the orientation shows red, for a stored red left half. */
const RED_SIDE: Record<number, string> = { 1: "left", 2: "right", 3: "right", 4: "left", 5: "top", 6: "top", 7: "bottom", 8: "bottom" };

describe("embedStampImage", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("shows a photo upright for camera orientation %i", async (orientation) => {
    const stored = twoColorImage(80, 40, "jpeg");
    const bytes = new Uint8Array(await stored.blob.arrayBuffer());
    const blob = new Blob([bytes.slice(0, 2), exifSegment(orientation), bytes.slice(2)]);
    const document = await PDFDocument.create();
    const { image, width, height, placement } = await embedStampImage(document, { ...stored, blob });
    expect([width, height]).toEqual(orientation > 4 ? [40, 80] : [80, 40]);
    const page = document.addPage([width, height]);
    page.pushOperators(concatTransformationMatrix(...placement(width, height)), drawObject(page.node.newXObject("Im", image.ref)));
    const raster = await renderPage(await document.save());
    const points: Record<string, [number, number]> = { left: [3, height / 2], right: [width - 4, height / 2], top: [width / 2, 3], bottom: [width / 2, height - 4] };
    const redSide = Object.entries(points).filter(([, [x, y]]) => isRed(raster.at(x, y))).map(([side]) => side);
    expect(redSide).toContain(RED_SIDE[orientation]);
    const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" }[RED_SIDE[orientation]] as string;
    expect(isBlue(raster.at(...points[opposite]))).toBe(true);
  });
});
