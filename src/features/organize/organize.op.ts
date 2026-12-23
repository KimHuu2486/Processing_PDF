import { degrees, PDFDocument, PDFName, type PDFPage } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { readExtras, restoreExtras } from "../../pdf/documentExtras";
import { normalizeRotation } from "../../pdf/geometry";
import { copySelectedPages } from "../../pdf/pageCopy";
import { frameOf } from "../../pdf/pageFrame";
import { movePageLabels } from "../../pdf/pageLabels";
import { validatePageIndices } from "../../pdf/validation";
import type { JobOutput } from "../../platform/job";
import { defineOperation } from "../../platform/operation";
import { message, organizeOperation, type OrganizedPage, type OrganizeInput } from "./operation";

const USER_UNIT = PDFName.of("UserUnit");

function turn(page: PDFPage, { rotation }: OrganizedPage): void {
  if (rotation !== 0) page.setRotation(degrees(normalizeRotation(page.getRotation().angle + rotation)));
}

/** Adds an empty page that is shown in the size in which `like` is shown after its turn. */
function insertBlank(document: PDFDocument, position: number, like: PDFPage, rotation: number): void {
  const { width, height } = frameOf(like);
  const page = document.insertPage(position, rotation % 180 === 0 ? [width, height] : [height, width]);
  const unit = like.node.get(USER_UNIT);
  if (unit) page.node.set(USER_UNIT, document === like.doc ? unit : unit.clone(document.context));
}

type Run = { source: PDFDocument; pages: readonly OrganizedPage[]; onPage: (position: number) => void };

/** Every page is still there and in order: the document is changed as it is, so nothing in it is lost. */
async function editInPlace(
  { source, pages, onPage }: Run,
  save: (document: PDFDocument) => Promise<JobOutput>,
): Promise<JobOutput> {
  const originals = source.getPages().slice();
  // Sizes come from the pages as they were, so blank pages are added before anything is turned.
  pages.forEach(({ pageIndex, rotation, isBlank }, position) => {
    if (isBlank) insertBlank(source, position, originals[pageIndex], rotation);
    onPage(position);
  });
  pages.filter(({ isBlank }) => !isBlank).forEach((page) => turn(originals[page.pageIndex], page));
  movePageLabels(source, (start) => pages.findIndex(({ pageIndex, isBlank }) => !isBlank && pageIndex === start));
  return save(source);
}

export default defineOperation(organizeOperation, async ({ file, pages, outputName }: OrganizeInput, context) => {
  const source = await loadPdf(file);
  validatePageIndices(pages.map(({ pageIndex }) => pageIndex), source.getPageCount());
  const onPage = (position: number) =>
    context.progress({
      phase: "processing",
      fraction: (position + 1) / pages.length,
      message: message("organize.progress", { current: position + 1, total: pages.length }),
    });

  const indices = pages.filter(({ isBlank }) => !isBlank).map(({ pageIndex }) => pageIndex);
  if (indices.length === source.getPageCount() && indices.every((index, position) => index === position)) {
    return editInPlace({ source, pages, onPage }, (document) => savePdf(document, outputName, context));
  }

  const output = await PDFDocument.create({ updateMetadata: false });
  // One call for all pages, so that shared fonts and images are copied once.
  const { pages: copies, warnings } = await copySelectedPages(source, indices, output);
  const pageMap = new Map<number, number>();
  const waiting = copies.values();
  pages.forEach((page, position) => {
    if (page.isBlank) {
      insertBlank(output, position, source.getPage(page.pageIndex), page.rotation);
    } else {
      const copy = waiting.next().value!;
      turn(copy, page);
      output.addPage(copy);
      if (!pageMap.has(page.pageIndex)) pageMap.set(page.pageIndex, position);
    }
    onPage(position);
  });
  const losses = restoreExtras(output, [{ extras: readExtras(source), pageMap }], { attachments: "keep" });
  const result = await savePdf(
    output,
    outputName,
    context,
    warnings.map(({ code, pageIndex }) => ({ code, page: (pageMap.get(pageIndex) ?? 0) + 1 })),
  );
  return { ...result, warnings: [...(result.warnings ?? []), ...losses] };
});
