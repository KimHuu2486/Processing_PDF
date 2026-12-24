import { formatPages } from "../../pdf/copyWarnings";
import { suffixedFileName } from "../../pdf/naming";
import { eachPage, selectPages } from "../../pdf/pageSelection";
import {
  createCanvas,
  encodeCanvas,
  POINTS_PER_INCH,
  releaseCanvas,
  withPdfReader,
} from "../../pdf/render";
import { JobError } from "../../platform/errors";
import type { OutputFile } from "../../platform/job";
import { defineOperation } from "../../platform/operation";
import { DEFAULT_QUALITY, IMAGE_FORMATS, message, pdfToImagesOperation } from "./operation";

const noWebp = () => new JobError("unsupported-file", { message: message("pdf-to-images.no-webp") });

/** Safari has no WebP encoder. Find out before a long job, not after its first page. */
async function assertCanEncode(mimeType: string): Promise<void> {
  const { canvas } = createCanvas(1, 1);
  const blob = await encodeCanvas(canvas, mimeType);
  releaseCanvas(canvas);
  if (!blob) throw noWebp();
}

export default defineOperation(
  pdfToImagesOperation,
  async ({ file, pages, format, dpi, quality = DEFAULT_QUALITY }, context) => {
    const { mimeType, extension } = IMAGE_FORMATS[format];
    if (format === "webp") await assertCanEncode(mimeType);
    context.progress({ phase: "loading", fraction: null });
    return withPdfReader(file, async (reader) => {
      const files: OutputFile[] = [];
      const reduced: number[] = [];
      const digits = String(reader.pageCount).length;
      const requested = dpi / POINTS_PER_INCH;
      await eachPage(
        selectPages(pages, reader.pageCount),
        context,
        (params) => message("pdf-to-images.progress", params),
        async (index) => {
          const number = String(index + 1).padStart(digits, "0");
          const blob = await reader.render(index, { scale: requested }, (canvas, { scale }) => {
            if (scale < requested) reduced.push(index + 1);
            return encodeCanvas(canvas, mimeType, quality);
          });
          if (!blob) throw noWebp();
          files.push({ name: suffixedFileName(file.name, `_page-${number}`, extension), mimeType, blob });
        },
      );
      return {
        files,
        warnings: reduced.length
          ? [message("pdf-to-images.lower-resolution", { pages: formatPages(reduced) })]
          : [],
      };
    });
  },
);
