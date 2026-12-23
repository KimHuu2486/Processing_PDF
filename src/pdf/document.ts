import { EncryptedPDFError, PDFDocument } from "@cantoo/pdf-lib";

import { describeError, JobError } from "../platform/errors";
import type { InputFile, JobOutput, OperationContext } from "../platform/job";
import { type CopyWarning, describeCopyWarnings } from "./copyWarnings";

/** Opens a PDF for editing. Errors name the file. */
export async function loadPdf({ blob, name: file }: InputFile): Promise<PDFDocument> {
  const bytes = await blob.arrayBuffer();
  let document: PDFDocument;
  try {
    document = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
  } catch (error) {
    const diagnostic = describeError(error);
    const encrypted = error instanceof EncryptedPDFError || /encrypt|password/i.test(diagnostic);
    throw new JobError(encrypted ? "encrypted-pdf" : "corrupt-pdf", { file, diagnostic });
  }
  if (document.getPageCount() === 0) throw new JobError("empty-pdf", { file });
  return document;
}

/** Serializes the document as the only file of a job. */
export async function savePdf(
  document: PDFDocument,
  name: string,
  context: OperationContext,
  copyWarnings: readonly CopyWarning[] = [],
): Promise<JobOutput> {
  context.progress({ phase: "saving", fraction: null });
  const bytes = await document.save({ addDefaultPage: false, useObjectStreams: true });
  const mimeType = "application/pdf";
  // pdf-lib always allocates an ordinary ArrayBuffer.
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mimeType });
  return { files: [{ name, mimeType, blob }], warnings: describeCopyWarnings(copyWarnings) };
}
