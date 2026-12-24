import {
  concatTransformationMatrix,
  drawObject,
  type PDFDocument,
  type PDFOperator,
  type PDFRef,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setGraphicsState,
} from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { addOpacity, addXObject, createStamp, drawOnPage } from "../../pdf/pageContent";
import { combineMatrices, type Matrix, type PageFrame } from "../../pdf/pageFrame";
import { embedStampImage } from "../../pdf/stampImage";
import { embedTextFont } from "../../pdf/textFont";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { layOutMarks, layOutText } from "./markLayout";
import { message, type WatermarkMark, watermarkOperation } from "./operation";


interface PreparedMark {
  readonly ref: PDFRef;
  sizeOn(frame: PageFrame): { width: number; height: number };
  /** From the stored drawing to a box of the given size at the origin. */
  matrix(width: number, height: number): Matrix;
}

async function prepareMark(document: PDFDocument, mark: WatermarkMark): Promise<PreparedMark> {
  if (mark.kind === "image") {
    const { image, width, height, placement } = await embedStampImage(document, mark.image);
    return {
      ref: image.ref,
      sizeOn: (frame) => ({ width: frame.width * mark.width, height: (frame.width * mark.width * height) / width }),
      matrix: placement,
    };
  }
  const font = await embedTextFont(document);
  const missing = font.missingCharacters(mark.text);
  if (missing) throw invalidInput(message("watermark.error.characters", { characters: missing }));
  const { fontSize } = mark;
  const { width, height, lines } = layOutText(mark.text, fontSize, (line, size) => font.widthOfText(line, size));
  const size = { width, height };
  const [red, green, blue] = mark.color;
  const stamp = createStamp(document.getPage(0), size, fontSize, (canvas) => {
    for (const { text, x, y } of lines) {
      if (text) font.drawText(canvas, text, { x, y, size: fontSize, color: rgb(red, green, blue) });
    }
  });
  return { ref: stamp.ref, sizeOn: () => size, matrix: () => [1, 0, 0, 1, 0, 0] };
}

export default defineOperation(watermarkOperation, async (input, context) => {
  const document = await loadPdf(input.file);
  const indices = [...new Set(input.pageIndices ?? document.getPageIndices())];
  validatePageIndices(indices, document.getPageCount());
  const mark = await prepareMark(document, input.mark);

  indices.forEach((index, done) => {
    drawOnPage(document.getPage(index), input.layer, (canvas, frame) => {
      const size = mark.sizeOn(frame);
      const key = addXObject(canvas, mark.ref);
      const operators: PDFOperator[] = [setGraphicsState(addOpacity(canvas, input.opacity))];
      for (const place of layOutMarks(frame, size, input)) {
        const matrix = combineMatrices(mark.matrix(size.width, size.height), place);
        operators.push(pushGraphicsState(), concatTransformationMatrix(...matrix), drawObject(key), popGraphicsState());
      }
      canvas.pushOperators(...operators);
    });
    context.progress({
      phase: "processing",
      fraction: (done + 1) / indices.length,
      message: message("watermark.progress", { current: done + 1, total: indices.length }),
    });
  });
  return savePdf(document, input.outputName, context);
});
