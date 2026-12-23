import { degrees, rgb, StandardFonts } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { calculatePageNumberPlacement, normalizeRotation } from "../../pdf/geometry";
import { validatePageRange } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, pageNumbersOperation } from "./operation";

export default defineOperation(pageNumbersOperation, async (input, context) => {
  const document = await loadPdf(input.file);
  const { start, end } = validatePageRange(input.range, document.getPageCount());
  const font = await document.embedFont(StandardFonts.Helvetica);
  const total = end - start + 1;

  for (let done = 0; done < total; done += 1) {
    const page = document.getPage(start - 1 + done);
    const text = String(input.startNumber + done);
    const placement = calculatePageNumberPlacement(
      page.getCropBox(),
      normalizeRotation(page.getRotation().angle),
      input.position,
      font.widthOfTextAtSize(text, input.fontSize),
      input.fontSize,
      input.margin,
    );
    page.drawText(text, {
      x: placement.x,
      y: placement.y,
      size: input.fontSize,
      font,
      color: rgb(0.12, 0.12, 0.14),
      rotate: degrees(placement.rotation),
    });
    context.progress({
      phase: "processing",
      fraction: (done + 1) / total,
      message: message("page-numbers.progress", { current: done + 1, total }),
    });
  }
  return savePdf(document, input.outputName, context);
});
