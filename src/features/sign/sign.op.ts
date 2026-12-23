import { concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState, rgb } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { addXObject, drawOnPage } from "../../pdf/pageContent";
import { combineMatrices, displayedToFrame } from "../../pdf/pageFrame";
import { isSigned } from "../../pdf/signatures";
import { embedStampImage, type StampImage } from "../../pdf/stampImage";
import { embedTextFont, preloadTextFont } from "../../pdf/textFont";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, type SignMark, signOperation, TEXT_LINE } from "./operation";

preloadTextFont();

export default defineOperation(signOperation, async ({ file, images, marks, outputName }, context) => {
  context.progress({ phase: "loading", fraction: null });
  const document = await loadPdf(file);
  validatePageIndices(marks.map(({ pageIndex }) => pageIndex), document.getPageCount());
  const warnings = isSigned(document) ? [message("sign.warning.signature")] : [];

  const used = new Map<number, StampImage>();
  for (const mark of marks) {
    if (mark.kind === "image" && !used.has(mark.image)) used.set(mark.image, await embedStampImage(document, images[mark.image]));
  }
  const texts = marks.flatMap((mark) => (mark.kind === "text" ? [mark.text] : []));
  const font = texts.length > 0 ? await embedTextFont(document) : undefined;
  const missing = font?.missingCharacters(texts.join(""));
  if (missing) throw invalidInput(message("sign.error.characters", { characters: missing }));

  const byPage = new Map<number, SignMark[]>();
  for (const mark of marks) byPage.set(mark.pageIndex, [...(byPage.get(mark.pageIndex) ?? []), mark]);
  let done = 0;
  for (const [pageIndex, pageMarks] of byPage) {
    context.signal.throwIfAborted();
    const page = document.getPage(pageIndex);
    drawOnPage(page, "over", (canvas) => {
      for (const mark of pageMarks) {
        const box = displayedToFrame(page, mark);
        if (mark.kind === "image") {
          const { image, placement } = used.get(mark.image)!;
          const matrix = combineMatrices(placement(box.width, box.height), [1, 0, 0, 1, box.x, box.y]);
          canvas.pushOperators(
            pushGraphicsState(),
            concatTransformationMatrix(...matrix),
            drawObject(addXObject(canvas, image.ref)),
            popGraphicsState(),
          );
          continue;
        }
        const lines = mark.text.split(/\r?\n/);
        const size = box.height / (lines.length * TEXT_LINE.height);
        const [red, green, blue] = mark.color;
        lines.forEach((line, index) => {
          if (!line.trim()) return;
          const y = box.y + box.height - (index * TEXT_LINE.height + TEXT_LINE.baseline) * size;
          font!.drawText(canvas, line, { x: box.x, y, size, color: rgb(red, green, blue) });
        });
      }
    });
    done += 1;
    context.progress({
      phase: "processing",
      fraction: done / byPage.size,
      message: message("sign.progress", { current: done, total: byPage.size }),
    });
  }
  return { ...(await savePdf(document, outputName, context)), warnings };
});
