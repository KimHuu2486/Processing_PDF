import { PDFArray, PDFDict, PDFName, PDFNumber } from "@cantoo/pdf-lib";

import { canvasIdOf, documentAnnotations } from "../../pdf/annotationEdits";
import { loadPdf } from "../../pdf/document";
import { isHidden } from "../../pdf/flattenAnnotations";
import { jsonOutput } from "../../pdf/jsonOutput";
import { pageToDisplayed } from "../../pdf/pageFrame";
import { resolve } from "../../pdf/pageResources";
import { isSigned } from "../../pdf/signatures";
import { defineOperation } from "../../platform/operation";
import { isLocked, isReply, noteCorner, repliesOf, shapeOf, textOf } from "./annotationDict";
import { NOTE_SIZE } from "./markGeometry";
import { type AnnotationReport, isShape, readAnnotationsOperation, type ReportedAnnotation } from "./operation";

/** Links and form fields have tools of their own, and pop-ups only show the text of others. */
const NOT_LISTED = new Set(["Link", "Widget", "Popup", ""]);

export default defineOperation(readAnnotationsOperation, async ({ file }) => {
  const document = await loadPdf(file);
  const all = documentAnnotations(document);
  const repliesTo = repliesOf(all);
  const annotations = all.flatMap((annotation): ReportedAnnotation[] => {
    const { id, page, pageIndex, dict, kind } = annotation;
    if (NOT_LISTED.has(kind) || isHidden(page, annotation) || isReply(annotation)) return [];
    const rect = resolve(document.context, dict.get(PDFName.of("Rect")));
    const numbers = rect instanceof PDFArray ? rect.asArray().map((item) => resolve(document.context, item)) : [];
    if (numbers.length !== 4 || !numbers.every((item) => item instanceof PDFNumber)) return [];
    const [x1, y1, x2, y2] = numbers.map((item) => (item as PDFNumber).asNumber());
    const box = kind === "Text"
      ? { ...noteCorner(page, [{ x: x1, y: y1 }, { x: x2, y: y2 }]), width: NOTE_SIZE, height: NOTE_SIZE }
      : pageToDisplayed(page, { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) });
    const look = resolve(document.context, dict.get(PDFName.of("AP")));
    const canvasId = canvasIdOf(annotation);
    const locked = isLocked(annotation);
    const shape = shapeOf(annotation);
    return [{
      id, pageIndex, canvasId, type: kind, ...box,
      // Without an id the page would go on showing the old one below the new one.
      shape: canvasId !== null && !locked && shape && isShape(shape) ? shape : null,
      hasLook: look instanceof PDFDict && look.has(PDFName.of("N")),
      contents: textOf(page, dict, "Contents"),
      author: textOf(page, dict, "T"),
      replies: repliesTo(annotation)
        .map((reply) => ({ author: textOf(reply.page, reply.dict, "T"), contents: textOf(reply.page, reply.dict, "Contents") }))
        .filter(({ contents }) => contents.trim()),
      canComment: !locked && kind !== "FreeText",
      isLocked: locked,
    }];
  });
  return jsonOutput(file.name, "_annotations", { isSigned: isSigned(document), annotations } satisfies AnnotationReport);
});
