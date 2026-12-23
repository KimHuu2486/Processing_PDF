import { concatTransformationMatrix, drawObject, PDFDocument, PDFName, popGraphicsState, pushGraphicsState } from "@cantoo/pdf-lib";

import type { Bookmark } from "../../pdf/bookmarkTree";
import { loadPdf, savePdf } from "../../pdf/document";
import { readExtras, restoreExtras } from "../../pdf/documentExtras";
import { copyPagesAsForms, type PageForm, UnreadablePageError } from "../../pdf/pageForms";
import { pruneObjects } from "../../pdf/pruneObjects";
import { JobError } from "../../platform/errors";
import type { InputFile, JobOutput, OperationContext } from "../../platform/job";
import { message } from "./operation";

const ANNOTS = PDFName.of("Annots");

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Sheet {
  readonly width: number;
  readonly height: number;
  /** A source page, or undefined for an empty place, in each cell. */
  readonly places: ReadonlyArray<{ readonly pageIndex: number | undefined; readonly cell: Cell }>;
}

/** Positions on the old page mean nothing on a sheet. */
const withoutViews = (bookmarks: readonly Bookmark[]): Bookmark[] =>
  bookmarks.map((bookmark) => ({ ...bookmark, view: undefined, children: withoutViews(bookmark.children) }));

/** Places whole pages on new sheets, scaled to fit and centred in their cells. */
export async function layOutSheets(
  file: InputFile,
  outputName: string,
  context: OperationContext,
  plan: (forms: readonly PageForm[]) => Sheet[],
): Promise<JobOutput> {
  const source = await loadPdf(file);
  const output = await PDFDocument.create({ updateMetadata: false });
  const { forms, losses } = await copyPagesAsForms(source, output, (current, total) =>
    context.progress({
      phase: "processing",
      fraction: current / total,
      message: message("page-layout.sheet-progress", { current, total }),
    })).catch((error: unknown) => {
    if (!(error instanceof UnreadablePageError)) throw error;
    throw new JobError("corrupt-pdf", {
      message: message("page-layout.error.unreadable-page", { page: error.pageNumber }),
      file: file.name,
      diagnostic: error.message,
    });
  });

  const pageMap = new Map<number, number>();
  plan(forms).forEach(({ width, height, places }, sheetIndex) => {
    const sheet = output.addPage([width, height]);
    for (const { pageIndex, cell } of places) {
      if (pageIndex === undefined) continue;
      pageMap.set(pageIndex, sheetIndex);
      const form = forms[pageIndex];
      const scale = Math.min(cell.width / form.width, cell.height / form.height);
      sheet.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(
          scale, 0, 0, scale,
          cell.x + (cell.width - scale * form.width) / 2,
          cell.y + (cell.height - scale * form.height) / 2,
        ),
        drawObject(sheet.node.newXObject("Page", form.ref)),
        popGraphicsState(),
      );
    }
    if (sheet.node.Annots()?.size() === 0) sheet.node.delete(ANNOTS);
  });
  const extras = readExtras(source);
  const warnings = restoreExtras(
    output,
    [{ extras: { ...extras, bookmarks: withoutViews(extras.bookmarks) }, pageMap }],
    { attachments: "keep" },
  );
  await pruneObjects(output);
  const result = await savePdf(output, outputName, context);
  return {
    ...result,
    warnings: [
      ...(losses.fields ? [message("page-layout.warning.fields-flattened")] : []),
      ...(losses.undrawnFields ? [message("page-layout.warning.fields-missing")] : []),
      ...(losses.links ? [message("page-layout.warning.links-removed")] : []),
      ...(losses.notes ? [message("page-layout.warning.notes-removed")] : []),
      ...warnings,
    ],
  };
}
