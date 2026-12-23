import { PDFDocument } from "@cantoo/pdf-lib";

import type { OperationContext, OutputFile } from "../platform/job";
import type { Message } from "../platform/messages";
import type { CopyWarning } from "./copyWarnings";
import { savePdf } from "./document";
import { type DocumentExtras, readExtras, restoreExtras } from "./documentExtras";
import { copySelectedPages } from "./pageCopy";
import { validatePageIndices } from "./validation";

export interface SelectionOptions {
  readonly name: string;
  readonly attachments: "keep" | "drop";
  /** Pass it when one source is used for several results. */
  readonly extras?: DocumentExtras;
  /** Called for each page, once it is in the result. */
  readonly onPage?: (current: number, total: number) => void;
}

/** Writes the given zero-based pages, in order, to a new file. */
export async function savePageSelection(
  source: PDFDocument,
  indices: readonly number[],
  { name, attachments, extras = readExtras(source), onPage }: SelectionOptions,
  context: OperationContext,
): Promise<{ file: OutputFile; warnings: readonly Message[] }> {
  validatePageIndices(indices, source.getPageCount());
  const target = await PDFDocument.create({ updateMetadata: false });
  const { pages, warnings } = await copySelectedPages(source, indices, target);
  const pageMap = new Map<number, number>();
  pages.forEach((page, position) => {
    target.addPage(page);
    if (!pageMap.has(indices[position])) pageMap.set(indices[position], position);
    onPage?.(position + 1, pages.length);
  });
  const losses = restoreExtras(target, [{ extras, pageMap }], { attachments });
  const copyWarnings = warnings.map(({ code, pageIndex }): CopyWarning => ({
    code,
    page: (pageMap.get(pageIndex) ?? 0) + 1,
  }));
  const output = await savePdf(target, name, context, copyWarnings);
  return { file: output.files[0], warnings: [...(output.warnings ?? []), ...losses] };
}
