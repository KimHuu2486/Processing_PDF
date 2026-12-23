import { PDFDocument } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { type CopiedPart, readExtras, restoreExtras } from "../../pdf/documentExtras";
import { copySelectedPages } from "../../pdf/pageCopy";
import type { InputFile, JobOutput, OperationContext } from "../../platform/job";
import type { Message } from "../../platform/messages";

export interface JoinOptions {
  /** In the order in which the files are read. */
  readonly sources: ReadonlyArray<{ readonly file: InputFile; readonly reverse?: boolean }>;
  readonly outputName: string;
  /** Orders the pages of the result. Page lists are in the order of the files. */
  readonly arrange: <P>(files: readonly (readonly P[])[]) => readonly P[];
  readonly describe: (file: number, files: number) => Message;
}

/** Copies the pages of several files into one, with their bookmarks and attached files. */
export async function joinFiles(
  { sources, outputName, arrange, describe }: JoinOptions,
  context: OperationContext,
): Promise<JobOutput> {
  const output = await PDFDocument.create({ updateMetadata: false });
  const copies: (Awaited<ReturnType<typeof copySelectedPages>> & {
    indices: number[];
    pageMap: Map<number, number>;
    part: CopiedPart;
  })[] = [];
  for (const [index, { file, reverse }] of sources.entries()) {
    const source = await loadPdf(file);
    const indices = source.getPageIndices();
    if (reverse) indices.reverse();
    const pageMap = new Map<number, number>();
    copies.push({
      ...(await copySelectedPages(source, indices, output)),
      indices,
      pageMap,
      part: { extras: readExtras(source), pageMap },
    });
    context.progress({
      phase: "processing",
      fraction: (index + 1) / sources.length,
      message: describe(index + 1, sources.length),
    });
  }

  const files = copies.map(({ pages, indices, pageMap }) =>
    pages.map((page, position) => ({ page, index: indices[position], pageMap })));
  for (const { page, index, pageMap } of arrange(files)) {
    pageMap.set(index, output.getPageCount());
    output.addPage(page);
  }
  const losses = restoreExtras(output, copies.map(({ part }) => part), { attachments: "keep" });
  const result = await savePdf(
    output,
    outputName,
    context,
    copies.flatMap(({ warnings, pageMap }) =>
      warnings.map(({ code, pageIndex }) => ({ code, page: (pageMap.get(pageIndex) ?? 0) + 1 }))),
  );
  return { ...result, warnings: [...(result.warnings ?? []), ...losses] };
}
