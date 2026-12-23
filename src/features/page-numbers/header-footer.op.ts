import { loadPdf, savePdf } from "../../pdf/document";
import { embedTextFont } from "../../pdf/textFont";
import { validatePageRange } from "../../pdf/validation";
import type { Locale } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { checkCharacters, drawEdgeTexts, fillTokens } from "./edgeText";
import { type EdgeTexts, headerFooterOperation, message } from "./operation";

function formatDate(date: string, locale: Locale): string {
  const options: Intl.DateTimeFormatOptions =
    locale === "vi" ? { day: "2-digit", month: "2-digit", year: "numeric" } : { dateStyle: "medium" };
  // Midnight UTC shown in UTC: the day never shifts with the time zone.
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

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
