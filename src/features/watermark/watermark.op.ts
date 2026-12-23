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
import { combineMatrices, type Matrix, type PageFrame, transformBox } from "../../pdf/pageFrame";
import { embedStampImage } from "../../pdf/stampImage";
import { embedTextFont } from "../../pdf/textFont";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, type WatermarkInput, type WatermarkMark, watermarkOperation } from "./operation";

const LINE_HEIGHT = 1.35;
/** Height of capital letters, the part of a line that looks centred. */
const CAP_HEIGHT = 0.7;
/** Keeps tiny marks from filling a page with drawing commands. */
const MAX_TILES = 2000;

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
  const lines = mark.text.trim().split(/\r?\n/);
  const widths = lines.map((line) => font.widthOfText(line, fontSize));
  const size = {
    width: Math.max(...widths),
    height: fontSize * (CAP_HEIGHT + LINE_HEIGHT * (lines.length - 1)),
  };
  const [red, green, blue] = mark.color;
  const stamp = createStamp(document.getPage(0), size, fontSize, (canvas) => {
    lines.forEach((line, index) => {
      if (!line) return;
      font.drawText(canvas, line, {
        x: (size.width - widths[index]) / 2,
        y: LINE_HEIGHT * fontSize * (lines.length - 1 - index),
        size: fontSize,
        color: rgb(red, green, blue),
      });
    });
  });
  return { ref: stamp.ref, sizeOn: () => size, matrix: () => [1, 0, 0, 1, 0, 0] };
}

/** Rotation around the origin. */
function turn(degrees: number): Matrix {
  const angle = (degrees * Math.PI) / 180;
  return [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0];
}

/** One matrix per mark, from a box at the origin to the page frame. */
function layOut(
  frame: PageFrame,
  size: { width: number; height: number },
  { placement, rotation }: Pick<WatermarkInput, "placement" | "rotation">,
): Matrix[] {
  const centered: Matrix = combineMatrices([1, 0, 0, 1, -size.width / 2, -size.height / 2], turn(rotation));
  if (placement.kind === "single") {
    const outer = transformBox(centered, { x: 0, y: 0, ...size });
    const { position, margin } = placement;
    const x = position.endsWith("left")
      ? margin + outer.width / 2
      : position.endsWith("right") ? frame.width - margin - outer.width / 2 : frame.width / 2;
    const y = position.startsWith("top")
      ? frame.height - margin - outer.height / 2
      : position.startsWith("bottom") ? margin + outer.height / 2 : frame.height / 2;
    return [combineMatrices(centered, [1, 0, 0, 1, x, y])];
  }

  // A grid along the turned axes that covers the page from its centre.
  const reach = Math.hypot(frame.width, frame.height) / 2;
  let [stepX, stepY] = [size.width + placement.gap, size.height + placement.gap];
  const count = (step: number) => 2 * Math.ceil(reach / step) + 1;
  const excess = Math.sqrt((count(stepX) * count(stepY)) / MAX_TILES);
  if (excess > 1) [stepX, stepY] = [stepX * excess, stepY * excess];
  const page = { left: 0, bottom: 0, right: frame.width, top: frame.height };
  const matrices: Matrix[] = [];
  const [columns, rows] = [Math.ceil(reach / stepX), Math.ceil(reach / stepY)];
  for (let row = -rows; row <= rows; row += 1) {
    for (let column = -columns; column <= columns; column += 1) {
      const moved: Matrix = [1, 0, 0, 1, column * stepX - size.width / 2, row * stepY - size.height / 2];
      const matrix = combineMatrices(combineMatrices(moved, turn(rotation)), [1, 0, 0, 1, frame.width / 2, frame.height / 2]);
      const box = transformBox(matrix, { x: 0, y: 0, ...size });
      const isVisible =
        box.x < page.right && box.x + box.width > page.left && box.y < page.top && box.y + box.height > page.bottom;
      if (isVisible) matrices.push(matrix);
    }
  }
  return matrices;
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
      for (const place of layOut(frame, size, input)) {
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
