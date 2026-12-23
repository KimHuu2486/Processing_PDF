import { PDFBool, PDFDict, type PDFDocument, PDFName } from "@cantoo/pdf-lib";

import { decodeText } from "../../pdf/bookmarks";
import { formatPages } from "../../pdf/copyWarnings";
import { loadPdf, savePdf } from "../../pdf/document";
import { FieldWriter } from "../../pdf/fillFields";
import { annotationsOf, flattenAnnotations, type PageAnnotation } from "../../pdf/flattenAnnotations";
import { FIELD_FLAGS, formOf, readFields, readTraits, readValue } from "../../pdf/formFields";
import { pageContentParts } from "../../pdf/pageContent";
import { currentAppearance } from "../../pdf/pageForms";
import { resolve } from "../../pdf/pageResources";
import { pruneObjects } from "../../pdf/pruneObjects";
import { isSigned } from "../../pdf/signatures";
import { preloadTextFont } from "../../pdf/textFont";
import { invalidInput } from "../../pdf/validation";
import type { Message } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { flattenOperation, message } from "./operation";

preloadTextFont();

const name = (value: string) => PDFName.of(value);
/** Flattening would destroy what these hold or do. */
const MEDIA = new Set(["FileAttachment", "RichMedia", "3D", "Movie", "Sound", "Screen"]);
const KEPT = new Set([...MEDIA, "Widget", "Link", "Popup", "PrinterMark", "TrapNet"]);

/** Draws values that the file stores without a picture. Returns the pages where that is not possible. */
async function completeFields(document: PDFDocument): Promise<Set<number>> {
  const { context } = document;
  const form = formOf(document);
  const redrawAll = resolve(context, form?.get(name("NeedAppearances"))) === PDFBool.True;
  const writer = new FieldWriter(document);
  const failed = new Set<number>();
  for (const field of readFields(document)) {
    const { kind, widgets, flags } = field;
    const missing = widgets.filter(({ dict }) => !dict.has(name("AP")));
    if (missing.length === 0 && !(redrawAll && kind !== "checkbox" && kind !== "radio")) continue;
    if (kind === "button" || kind === "signature") continue;
    if (kind === "checkbox" || kind === "radio") {
      const value = readValue(document, field);
      if (value !== false && value !== null) await writer.write(field, value);
      continue;
    }
    if (kind === "text" && (flags & FIELD_FLAGS.password) !== 0) continue;
    if (!(await writer.redraw(field))) widgets.forEach(({ pageIndex }) => pageIndex !== null && failed.add(pageIndex));
  }
  return failed;
}

export default defineOperation(flattenOperation, async ({ file, fields, annotations, outputName }, context) => {
  context.progress({ phase: "loading", fraction: null });
  const document = await loadPdf(file);
  const signed = isSigned(document);
  const pages = document.getPages();
  const isNote = ({ kind }: PageAnnotation) => kind !== "" && !KEPT.has(kind);
  const isChosen = (annotation: PageAnnotation) => (annotation.kind === "Widget" ? fields : annotations && isNote(annotation));
  if (fields && readTraits(document, []).hasXfa && readFields(document).length === 0) throw invalidInput(message("flatten.error.xfa"));
  if (!pages.some((page) => annotationsOf(page).some(isChosen))) throw invalidInput(message("flatten.error.nothing-found"));

  const undrawnFields = fields ? await completeFields(document) : new Set<number>();
  const [undrawnNotes, noteTexts, media] = [new Set<number>(), new Set<number>(), new Set<number>()];
  pages.forEach((page, index) => {
    context.signal.throwIfAborted();
    const chosen = new Set<PDFDict>();
    for (const annotation of annotationsOf(page)) {
      const { dict, kind } = annotation;
      if (annotations && MEDIA.has(kind)) media.add(index);
      if (!isChosen(annotation)) continue;
      if (kind !== "Widget" && !currentAppearance(document, dict)) {
        undrawnNotes.add(index);
        continue;
      }
      chosen.add(dict);
      if (kind !== "Widget" && kind !== "FreeText" && decodeText(resolve(document.context, dict.get(name("Contents"))))?.trim()) noteTexts.add(index);
    }
    if (chosen.size > 0) {
      try {
        pageContentParts(page);
      } catch {
        throw invalidInput(message("flatten.error.damaged-page", { page: index + 1 }));
      }
      flattenAnnotations(page, ({ dict }) => chosen.has(dict));
    }
    context.progress({ phase: "processing", fraction: (index + 1) / pages.length, message: message("flatten.progress", { page: index + 1, total: pages.length }) });
  });
  if (fields) document.catalog.delete(name("AcroForm"));
  document.catalog.delete(name("Perms"));
  await pruneObjects(document);

  const warnings: Message[] = [];
  const warnPages = (key: Parameters<typeof message>[0], indices: ReadonlySet<number>) => {
    if (indices.size > 0) warnings.push(message(key, { pages: formatPages([...indices].map((index) => index + 1)) }));
  };
  warnPages("flatten.warning.undrawn-notes", undrawnNotes);
  warnPages("flatten.warning.undrawn-fields", undrawnFields);
  warnPages("flatten.warning.note-texts", noteTexts);
  warnPages("flatten.warning.media", media);
  if (signed) warnings.push(message("flatten.warning.signature"));
  return { files: (await savePdf(document, outputName, context)).files, warnings };
});
