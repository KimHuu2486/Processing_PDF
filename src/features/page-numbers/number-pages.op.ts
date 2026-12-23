import { loadPdf, savePdf } from "../../pdf/document";
import { embedTextFont } from "../../pdf/textFont";
import { validatePageRange } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { fillTokens } from "./edgeLayout";
import { checkCharacters, drawEdgeTexts } from "./edgeText";
import { formatNumber } from "./numberStyles";
import { message, numberPagesOperation } from "./operation";

export default defineOperation(numberPagesOperation, async (input, context) => {
  const { template, style, startNumber, position, facingPages, fontSize, margin } = input;
  const document = await loadPdf(input.file);
  const { start, end } = validatePageRange(input.range, document.getPageCount());
  const font = await embedTextFont(document);
  checkCharacters(font, [template]);
  const total = end - start + 1;
  const [edge, place] = position.split("-") as ["top" | "bottom", "left" | "center" | "right"];

  for (let done = 0; done < total; done += 1) {
    const pageNumber = start + done;
    const text = fillTokens(template, {
      page: formatNumber(startNumber + done, style),
      total: formatNumber(startNumber + total - 1, style),
    });
    drawEdgeTexts(document.getPage(pageNumber - 1), { [edge]: { [place]: text } }, {
      font,
      fontSize,
      margin,
      pageNumber,
      mirrored: facingPages && pageNumber % 2 === 0,
    });
    context.progress({
      phase: "processing",
      fraction: (done + 1) / total,
      message: message("page-numbers.progress", { current: done + 1, total }),
    });
  }
  return savePdf(document, input.outputName, context);
});
