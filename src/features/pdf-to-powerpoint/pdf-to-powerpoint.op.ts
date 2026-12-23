import { formatPages } from "../../pdf/copyWarnings";
import { suffixedFileName } from "../../pdf/naming";
import { eachPage, selectPages } from "../../pdf/pageSelection";
import { encodeCanvas, POINTS_PER_INCH, withPdfReader } from "../../pdf/render";
import { JobError } from "../../platform/errors";
import { defineOperation } from "../../platform/operation";
import { DEFAULT_SLIDE_DPI, message, pdfToPowerPointOperation } from "./operation";
import { type Slide, writePresentation } from "./presentation";

const MIME_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
/** Text and drawings stay sharp as PNG; photos would be many times larger. */
const PNG_ALLOWANCE = 1.5;

async function encodeSlide(canvas: OffscreenCanvas): Promise<Pick<Slide, "image" | "extension">> {
  const png = await encodeCanvas(canvas, "image/png");
  const jpeg = await encodeCanvas(canvas, "image/jpeg", 0.92);
  const isPng = png && (!jpeg || png.size <= jpeg.size * PNG_ALLOWANCE);
  const blob = isPng ? png : jpeg;
  if (!blob) throw new JobError("internal", { diagnostic: "No image encoder" });
  return { image: new Uint8Array(await blob.arrayBuffer()), extension: isPng ? "png" : "jpg" };
}

export default defineOperation(
  pdfToPowerPointOperation,
  async ({ file, pages, dpi = DEFAULT_SLIDE_DPI }, context) => {
    context.progress({ phase: "loading", fraction: null });
    const slides: Slide[] = [];
    const otherSizes: number[] = [];
    await withPdfReader(file, (reader) =>
      eachPage(
        selectPages(pages, reader.pageCount),
        context,
        (params) => message("pdf-to-powerpoint.progress", params),
        async (index) => {
          const { width, height } = await reader.pageSize(index);
          const image = await reader.render(index, { scale: dpi / POINTS_PER_INCH }, encodeSlide);
          slides.push({ ...image, width, height, description: `${index + 1}` });
          const [first] = slides;
          if (Math.abs(first.width - width) > 1 || Math.abs(first.height - height) > 1) otherSizes.push(index + 1);
        },
      ));
    context.progress({ phase: "saving", fraction: null });
    const name = suffixedFileName(file.name, "", ".pptx");
    const bytes = writePresentation(name.slice(0, -".pptx".length), slides);
    return {
      files: [{ name, mimeType: MIME_TYPE, blob: new Blob([bytes], { type: MIME_TYPE }) }],
      warnings: otherSizes.length
        ? [message("pdf-to-powerpoint.mixed-sizes", { pages: formatPages(otherSizes) })]
        : [],
    };
  },
);
