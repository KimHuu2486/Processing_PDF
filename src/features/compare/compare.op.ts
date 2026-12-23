import { dataOutput } from "../../pdf/jobData";
import { suffixedFileName } from "../../pdf/naming";
import { eachPage } from "../../pdf/pageSelection";
import { readTextLines } from "../../pdf/pageText";
import { createCanvas, encodeCanvas, type PdfReader, POINTS_PER_INCH, releaseCanvas, withPdfReader } from "../../pdf/render";
import type { OutputFile } from "../../platform/job";
import { defineOperation } from "../../platform/operation";
import {
  compareOperation,
  type ComparisonReport,
  DEFAULT_COMPARE_DPI,
  DEFAULT_TOLERANCE,
  message,
  type PageComparison,
} from "./operation";
import { comparePixels } from "./pixelDiff";
import { diffWords } from "./textDiff";

async function readWords(reader: PdfReader, index: number): Promise<string[]> {
  if (index >= reader.pageCount) return [];
  const lines = await reader.withPage(index, readTextLines);
  return lines.flatMap(({ text }) => text.split(" ")).filter(Boolean);
}

/** Renders a page onto white paper of the given size, aligned to the top left. */
function readPixels(reader: PdfReader, index: number, scale: number, width: number, height: number): Promise<ImageData> {
  return reader.render(index, { scale }, async (canvas) => {
    const paper = createCanvas(width, height, { alpha: false, willReadFrequently: true });
    try {
      paper.context.fillStyle = "white";
      paper.context.fillRect(0, 0, width, height);
      paper.context.drawImage(canvas, 0, 0);
      return paper.context.getImageData(0, 0, width, height);
    } finally {
      releaseCanvas(paper.canvas);
    }
  });
}

async function toPng(image: ImageData): Promise<Blob | null> {
  const { canvas, context } = createCanvas(image.width, image.height);
  try {
    context.putImageData(image, 0, 0);
    return await encodeCanvas(canvas, "image/png");
  } finally {
    releaseCanvas(canvas);
  }
}

export default defineOperation(
  compareOperation,
  async ({ before, after, tolerance = DEFAULT_TOLERANCE, dpi = DEFAULT_COMPARE_DPI }, context) => {
    context.progress({ phase: "loading", fraction: null });
    return withPdfReader(before, (oldReader) => withPdfReader(after, async (newReader) => {
      const pages: PageComparison[] = [];
      const images: OutputFile[] = [];
      const total = Math.max(oldReader.pageCount, newReader.pageCount);
      const digits = String(total).length;

      async function comparePage(index: number): Promise<PageComparison> {
        const text = diffWords(await readWords(oldReader, index), await readWords(newReader, index));
        if (index >= oldReader.pageCount) return { status: "added", text, regions: [], changedShare: 1 };
        if (index >= newReader.pageCount) return { status: "removed", text, regions: [], changedShare: 1 };

        const [oldSize, newSize] = [await oldReader.pageSize(index), await newReader.pageSize(index)];
        const size = {
          width: Math.max(oldSize.width, newSize.width),
          height: Math.max(oldSize.height, newSize.height),
        };
        // Low enough for both renderers' limits, so that both use the same scale.
        const scale = Math.min(dpi / POINTS_PER_INCH, 8000 / Math.max(size.width, size.height));
        const [width, height] = [Math.ceil(size.width * scale), Math.ceil(size.height * scale)];
        const oldPixels = await readPixels(oldReader, index, scale, width, height);
        const newPixels = await readPixels(newReader, index, scale, width, height);
        const { changedPixels, regions } = comparePixels(oldPixels, newPixels, tolerance);
        if (changedPixels > 0) {
          const blob = await toPng(newPixels);
          const number = String(index + 1).padStart(digits, "0");
          const name = suffixedFileName(after.name, `_diff-${number}`, ".png");
          if (blob) images.push({ name, mimeType: "image/png", blob });
        }
        const sizeChanged =
          Math.abs(oldSize.width - newSize.width) > 0.5 || Math.abs(oldSize.height - newSize.height) > 0.5;
        return {
          status: text.length || changedPixels || sizeChanged ? "changed" : "same",
          text,
          regions: regions.map((region) => ({
            x: region.x / scale,
            y: region.y / scale,
            width: region.width / scale,
            height: region.height / scale,
          })),
          changedShare: changedPixels / (width * height),
          ...(sizeChanged && { sizeChanged }),
        };
      }

      await eachPage(
        Array.from({ length: total }, (_, index) => index),
        context,
        (params) => message("compare.progress", params),
        async (index) => void pages.push(await comparePage(index)),
      );
      const report: ComparisonReport = {
        beforePages: oldReader.pageCount,
        afterPages: newReader.pageCount,
        pages,
      };
      const { files } = dataOutput("comparison.json", report);
      return { files: [...files, ...images] };
    }));
  },
);
