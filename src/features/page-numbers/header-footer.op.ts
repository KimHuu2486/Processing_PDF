import { loadPdf, savePdf } from "../../pdf/document";
import { embedTextFont } from "../../pdf/textFont";
import { validatePageRange } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { fillTokens, formatDate } from "./edgeLayout";
import { checkCharacters, drawEdgeTexts } from "./edgeText";
import { type EdgeTexts, headerFooterOperation, message } from "./operation";

export default defineOperation(headerFooterOperation, async (input, context) => {
  const { header, footer, startNumber, facingPages, fontSize, margin } = input;
  const document = await loadPdf(input.file);
  const pageCount = document.getPageCount();
  const { start, end } = validatePageRange(input.range, pageCount);
  const font = await embedTextFont(document);
  checkCharacters(font, [header, footer].flatMap(({ left, center, right }) => [left, center, right]));
  const date = formatDate(input.date, input.locale);
  const count = end - start + 1;

  for (let done = 0; done < count; done += 1) {
    const pageNumber = start + done;
    const values = { page: String(startNumber + done), total: String(pageCount), date };
    const fill = ({ left, center, right }: EdgeTexts): EdgeTexts => ({
      left: left && fillTokens(left, values),
      center: center && fillTokens(center, values),
      right: right && fillTokens(right, values),
    });
    drawEdgeTexts(document.getPage(pageNumber - 1), { top: fill(header), bottom: fill(footer) }, {
      font,
      fontSize,
      margin,
      pageNumber,
      mirrored: facingPages && pageNumber % 2 === 0,
    });
    context.progress({
      phase: "processing",
      fraction: (done + 1) / count,
      message: message("page-numbers.header-footer-progress", { current: done + 1, total: count }),
    });
  }
  return savePdf(document, input.outputName, context);
});
