import { JobError } from "../../platform/errors";
import { coreMessage } from "../../platform/messages";
import { readPdfMetadata } from "./pdfMetadata";

export type SelectedPdf = {
  file: File;
  pageCount: number;
};

/**
 * Admits a PDF that can be edited. PDF.js opens files protected only by an
 * owner password, but the engine cannot rewrite them, so they stop here. A
 * tool that handles encrypted files should use readPdfMetadata instead.
 */
export async function selectPdf(file: File, signal?: AbortSignal): Promise<SelectedPdf> {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
    throw new JobError("unsupported-file", { message: coreMessage("core.input.not-pdf") });
  }
  const { pageCount, encrypted } = await readPdfMetadata(file, signal);
  if (encrypted) {
    throw new JobError("encrypted-pdf", { message: coreMessage("core.input.pdf-encrypted") });
  }
  return { file, pageCount };
}
