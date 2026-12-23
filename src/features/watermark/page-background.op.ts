import {
  concatTransformationMatrix,
  drawObject,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setGraphicsState,
} from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { addOpacity, addXObject, drawOnPage } from "../../pdf/pageContent";
import { combineMatrices } from "../../pdf/pageFrame";
import { embedStampImage } from "../../pdf/stampImage";
import { validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { fitImage } from "./markLayout";
import { message, pageBackgroundOperation } from "./operation";

export default defineOperation(pageBackgroundOperation, async (input, context) => {
  const { background, opacity } = input;
  const document = await loadPdf(input.file);
  const indices = [...new Set(input.pageIndices ?? document.getPageIndices())];
  validatePageIndices(indices, document.getPageCount());
  const stamp = background.kind === "image" ? await embedStampImage(document, background.image) : undefined;

  indices.forEach((index, done) => {
    drawOnPage(document.getPage(index), "under", (canvas, frame) => {
      if (background.kind === "color") {
        const [red, green, blue] = background.color;
        canvas.drawRectangle({ x: 0, y: 0, width: frame.width, height: frame.height, color: rgb(red, green, blue), opacity });
        return;
      }
      if (!stamp) return;
      const { width, height, x, y } = fitImage(frame, stamp, background.fit);
      const matrix = combineMatrices(stamp.placement(width, height), [1, 0, 0, 1, x, y]);
      canvas.pushOperators(
        pushGraphicsState(),
        setGraphicsState(addOpacity(canvas, opacity)),
        concatTransformationMatrix(...matrix),
        drawObject(addXObject(canvas, stamp.image.ref)),
        popGraphicsState(),
      );
    });
    context.progress({
      phase: "processing",
      fraction: (done + 1) / indices.length,
      message: message("watermark.background-progress", { current: done + 1, total: indices.length }),
    });
  });
  return savePdf(document, input.outputName, context);
});
