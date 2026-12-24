import { PDFArray, PDFName, PDFNumber } from "@cantoo/pdf-lib";

import { loadPdf } from "../../pdf/document";
import { isHidden } from "../../pdf/flattenAnnotations";
import { jsonOutput } from "../../pdf/jsonOutput";
import { readLinks } from "../../pdf/links";
import { pageToDisplayed } from "../../pdf/pageFrame";
import { resolve } from "../../pdf/pageResources";
import { isSigned } from "../../pdf/signatures";
import { defineOperation } from "../../platform/operation";
import { type LinkReport, readLinksOperation, type ReportedLink } from "./operation";

export default defineOperation(readLinksOperation, async ({ file }) => {
  const document = await loadPdf(file);
  const links = readLinks(document).flatMap(({ annotation, target }): ReportedLink[] => {
    const { id, page, pageIndex, dict } = annotation;
    const rect = resolve(document.context, dict.get(PDFName.of("Rect")));
    const numbers = rect instanceof PDFArray ? rect.asArray().map((item) => resolve(document.context, item)) : [];
    if (isHidden(page, annotation) || numbers.length !== 4 || !numbers.every((item) => item instanceof PDFNumber)) return [];
    const [x1, y1, x2, y2] = numbers.map((item) => (item as PDFNumber).asNumber());
    const box = pageToDisplayed(page, { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) });
    return box.width > 0 && box.height > 0 ? [{ id, pageIndex, ...box, target }] : [];
  });
  return jsonOutput(file.name, "_links", { isSigned: isSigned(document), links } satisfies LinkReport);
});
