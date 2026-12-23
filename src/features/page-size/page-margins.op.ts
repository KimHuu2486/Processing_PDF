import { loadPdf, savePdf } from "../../pdf/document";
import { frameOf } from "../../pdf/pageFrame";
import { type Refit, refitPages } from "../../pdf/refitPage";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, pageMarginsOperation } from "./operation";

/** Content smaller than this share of its size is not readable. */
const MIN_SCALE = 0.1;

export default defineOperation(pageMarginsOperation, async (input, context) => {
  const { top, right, bottom, left } = input.margins;
  const document = await loadPdf(input.file);
  const indices = [...new Set(input.pageIndices ?? document.getPageIndices())];
  validatePageIndices(indices, document.getPageCount());

  const refits = new Map(indices.map((index): [number, Refit] => {
    const { width, height } = frameOf(document.getPage(index));
    if (input.mode === "expand") {
      return [index, { width: width + left + right, height: height + top + bottom, scale: 1, left, bottom }];
    }
    const [freeWidth, freeHeight] = [width - left - right, height - top - bottom];
    const scale = Math.min(freeWidth / width, freeHeight / height);
    if (!(scale >= MIN_SCALE)) throw invalidInput(message("page-size.error.page-too-small", { page: index + 1 }));
    return [index, {
      width,
      height,
      scale,
      left: left + (freeWidth - scale * width) / 2,
      bottom: bottom + (freeHeight - scale * height) / 2,
    }];
  }));

  let done = 0;
  refitPages(document, refits, () => {
    done += 1;
    context.progress({
      phase: "processing",
      fraction: done / indices.length,
      message: message("page-size.margins-progress", { current: done, total: indices.length }),
    });
  });
  return savePdf(document, input.outputName, context);
});
