import { PDFName, PDFNumber } from "@cantoo/pdf-lib";

import { formatPages } from "../../pdf/copyWarnings";
import { loadPdf, savePdf } from "../../pdf/document";
import { frameOf } from "../../pdf/pageFrame";
import { type Refit, refitPages } from "../../pdf/refitPage";
import { validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, resizePagesOperation } from "./operation";

/** Rounding must not report a page of the same size as cut off. */
const TOLERANCE = 0.5;

export default defineOperation(resizePagesOperation, async (input, context) => {
  const document = await loadPdf(input.file);
  const indices = [...new Set(input.pageIndices ?? document.getPageIndices())];
  validatePageIndices(indices, document.getPageCount());
  const [short, long] = [input.size.width, input.size.height].sort((a, b) => a - b);
  const cutOff: number[] = [];

  const refits = new Map(indices.map((index): [number, Refit] => {
    const page = document.getPage(index);
    const frame = frameOf(page);
    const isLandscape = input.orientation === "auto" ? frame.width > frame.height : input.orientation === "landscape";
    // Some large pages count in units of more than one point.
    const unit = page.node.lookupMaybe(PDFName.of("UserUnit"), PDFNumber)?.asNumber() ?? 1;
    const [width, height] = (isLandscape ? [long, short] : [short, long]).map((side) => side / unit);
    const scale = input.content === "fit" ? Math.min(width / frame.width, height / frame.height) : 1;
    if (scale * frame.width > width + TOLERANCE || scale * frame.height > height + TOLERANCE) cutOff.push(index + 1);
    return [index, {
      width,
      height,
      scale,
      left: (width - scale * frame.width) / 2,
      bottom: (height - scale * frame.height) / 2,
    }];
  }));

  let done = 0;
  refitPages(document, refits, () => {
    done += 1;
    context.progress({
      phase: "processing",
      fraction: done / indices.length,
      message: message("page-size.resize-progress", { current: done, total: indices.length }),
    });
  });
  const output = await savePdf(document, input.outputName, context);
  return cutOff.length === 0
    ? output
    : { ...output, warnings: [message("page-size.warning.cut-off", { pages: formatPages(cutOff) })] };
});
