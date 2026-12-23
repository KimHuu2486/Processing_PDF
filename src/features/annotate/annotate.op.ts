import { documentAnnotations, removeAnnotations } from "../../pdf/annotationEdits";
import { loadPdf, savePdf } from "../../pdf/document";
import { pruneObjects } from "../../pdf/pruneObjects";
import { isSigned } from "../../pdf/signatures";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { addAnnotation, isAnnotation, isLocked, repliesOf, setContents, setShape, SUBTYPES, touch } from "./annotationDict";
import { annotateOperation, message } from "./operation";

export default defineOperation(annotateOperation, async ({ file, added, changed, removed, author, outputName }, context) => {
  context.progress({ phase: "loading", fraction: null });
  const document = await loadPdf(file);
  validatePageIndices(added.map(({ pageIndex }) => pageIndex), document.getPageCount());
  const all = documentAnnotations(document);
  const byId = new Map(all.map((annotation) => [annotation.id, annotation]));
  const find = (id: string) => {
    const annotation = byId.get(id);
    if (!annotation || !isAnnotation(annotation) || isLocked(annotation)) throw invalidInput(message("annotate.error.shape"));
    return annotation;
  };
  const warnings = isSigned(document) ? [message("annotate.warning.signature")] : [];
  const gone = removed.map(find);

  context.progress({ phase: "processing", fraction: null });
  for (const { id, shape, contents } of changed) {
    const { page, dict, kind } = find(id);
    if (shape) {
      if (SUBTYPES[shape.kind] !== kind) throw invalidInput(message("annotate.error.shape"));
      setShape(page, dict, shape);
    }
    if (contents !== undefined) setContents(dict, contents);
    touch(dict);
  }
  // Drawings that were replaced would stay in the file.
  if (changed.length > 0) await pruneObjects(document);
  for (const { pageIndex, shape, contents } of added) addAnnotation(document.getPage(pageIndex), shape, contents, author);
  const repliesTo = repliesOf(all);
  await removeAnnotations(document, [...new Set(gone.flatMap((annotation) => [annotation, ...repliesTo(annotation)]))]);
  return { ...(await savePdf(document, outputName, context)), warnings };
});
