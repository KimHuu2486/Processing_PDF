import {
  closePath, concatTransformationMatrix, drawObject, fill, LineCapStyle, lineTo, moveTo, popGraphicsState, pushGraphicsState, rgb,
  setFillingRgbColor, setGraphicsState,
} from "@cantoo/pdf-lib";

import { documentAnnotations, removeAnnotations } from "../../pdf/annotationEdits";
import type { RgbColor } from "../../pdf/color";
import { loadPdf, savePdf } from "../../pdf/document";
import { addLink, changeLink } from "../../pdf/links";
import { addOpacity, addXObject, type Canvas, drawOnPage } from "../../pdf/pageContent";
import { combineMatrices, displayedToFrame } from "../../pdf/pageFrame";
import { isSigned } from "../../pdf/signatures";
import { embedStampImage, type StampImage } from "../../pdf/stampImage";
import { embedTextFont, type TextFont } from "../../pdf/textFont";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { TEXT_LINE } from "../shared/editor/textLayout";
import { arrowOf } from "./arrow";
import { type EditMark, editOperation, message } from "./operation";

const colorOf = ([red, green, blue]: RgbColor) => rgb(red, green, blue);

type Page = ReturnType<Awaited<ReturnType<typeof loadPdf>>["getPage"]>;

function drawMark(page: Page, canvas: Canvas, mark: EditMark, images: ReadonlyMap<number, StampImage>, font: TextFont | undefined): void {
  // Pages can count in other units than points.
  const unit = displayedToFrame(page, { x: 0, y: 0, width: 1, height: 1 }).width;
  if (mark.kind === "line") {
    const [from, to] = [mark.from, mark.to].map(({ x, y }) => displayedToFrame(page, { x, y, width: 0, height: 0 }));
    const thickness = mark.thickness * unit;
    const { shaftEnd, head } = arrowOf(mark.from, mark.to, mark.thickness);
    const end = mark.hasArrow ? displayedToFrame(page, { ...shaftEnd, width: 0, height: 0 }) : to;
    canvas.drawLine({
      start: from, end, thickness, color: colorOf(mark.color), opacity: mark.opacity,
      lineCap: mark.hasArrow ? LineCapStyle.Butt : LineCapStyle.Round,
    });
    if (!mark.hasArrow) return;
    const [tip, left, right] = head.map((point) => displayedToFrame(page, { ...point, width: 0, height: 0 }));
    const [red, green, blue] = mark.color;
    canvas.pushOperators(
      pushGraphicsState(), setGraphicsState(addOpacity(canvas, mark.opacity)), setFillingRgbColor(red, green, blue),
      moveTo(tip.x, tip.y), lineTo(left.x, left.y), lineTo(right.x, right.y), closePath(), fill(), popGraphicsState(),
    );
    return;
  }
  const box = displayedToFrame(page, mark);
  if (mark.kind === "image") {
    const { image, placement } = images.get(mark.image)!;
    const matrix = combineMatrices(placement(box.width, box.height), [1, 0, 0, 1, box.x, box.y]);
    canvas.pushOperators(
      pushGraphicsState(), concatTransformationMatrix(...matrix), drawObject(addXObject(canvas, image.ref)), popGraphicsState(),
    );
  } else if (mark.kind === "text") {
    const size = mark.size * unit;
    mark.lines.forEach((line, index) => {
      if (!line.trim()) return;
      const room = box.width - font!.widthOfText(line, size);
      const x = box.x + (mark.align === "left" ? 0 : mark.align === "center" ? room / 2 : room);
      const y = box.y + box.height - (index * TEXT_LINE.height + TEXT_LINE.baseline) * size;
      font!.drawText(canvas, line, { x, y, size, color: colorOf(mark.color) });
    });
  } else {
    // The line stays inside the box.
    const width = mark.line ? Math.min(mark.thickness * unit, box.width, box.height) : 0;
    const paint = {
      ...(mark.fill ? { color: colorOf(mark.fill), opacity: mark.opacity } : {}),
      ...(mark.line ? { borderColor: colorOf(mark.line), borderWidth: width, borderOpacity: mark.opacity } : {}),
    };
    if (mark.kind === "rectangle") {
      canvas.drawRectangle({ x: box.x + width / 2, y: box.y + width / 2, width: box.width - width, height: box.height - width, ...paint });
    } else {
      canvas.drawEllipse({
        x: box.x + box.width / 2, y: box.y + box.height / 2,
        xScale: (box.width - width) / 2, yScale: (box.height - width) / 2, ...paint,
      });
    }
  }
}

export default defineOperation(editOperation, async ({ file, images, marks, links, outputName }, context) => {
  context.progress({ phase: "loading", fraction: null });
  const document = await loadPdf(file);
  const targets = [...links.added, ...links.changed].flatMap(({ target }) => (target?.kind === "page" ? [target.pageIndex] : []));
  validatePageIndices([...marks, ...links.added].map(({ pageIndex }) => pageIndex).concat(targets), document.getPageCount());
  const existing = new Map(documentAnnotations(document).filter(({ kind }) => kind === "Link").map((link) => [link.id, link]));
  if ([...links.changed.map(({ id }) => id), ...links.removed].some((id) => !existing.has(id))) throw invalidInput(message("edit.error.link"));
  const warnings = isSigned(document) ? [message("edit.warning.signature")] : [];

  const used = new Map<number, StampImage>();
  for (const mark of marks) {
    if (mark.kind === "image" && !used.has(mark.image)) used.set(mark.image, await embedStampImage(document, images[mark.image]));
  }
  const texts = marks.flatMap((mark) => (mark.kind === "text" ? mark.lines : []));
  const font = texts.length > 0 ? await embedTextFont(document) : undefined;
  const missing = font?.missingCharacters(texts.join(""));
  if (missing) throw invalidInput(message("edit.error.characters", { characters: [...missing].join(" ") }));

  for (const { id, ...change } of links.changed) changeLink(existing.get(id)!, change);
  for (const { pageIndex, target, ...box } of links.added) addLink(document.getPage(pageIndex), box, target);
  await removeAnnotations(document, links.removed.map((id) => existing.get(id)!));

  const byPage = new Map<number, EditMark[]>();
  for (const mark of marks) byPage.set(mark.pageIndex, [...(byPage.get(mark.pageIndex) ?? []), mark]);
  let done = 0;
  for (const [pageIndex, pageMarks] of byPage) {
    context.signal.throwIfAborted();
    const page = document.getPage(pageIndex);
    const covers = pageMarks.flatMap((mark): EditMark[] =>
      mark.kind === "text" && mark.cover
        ? [{ ...mark.cover, kind: "rectangle", pageIndex, line: null, fill: mark.cover.color, thickness: 1, opacity: 1 }]
        : []);
    drawOnPage(page, "over", (canvas) => {
      for (const mark of [...covers, ...pageMarks]) drawMark(page, canvas, mark, used, font);
    });
    done += 1;
    context.progress({
      phase: "processing",
      fraction: done / byPage.size,
      message: message("edit.progress", { current: done, total: byPage.size }),
    });
  }
  return { ...(await savePdf(document, outputName, context)), warnings };
});
