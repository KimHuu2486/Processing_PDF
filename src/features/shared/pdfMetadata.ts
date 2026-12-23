import { loadPdfDocument } from "./pdfDocuments";

export type PdfMetadata = {
  pageCount: number;
  /** True even when the file opens without asking for a password. */
  encrypted: boolean;
};

export async function readPdfMetadata(file: File, signal?: AbortSignal): Promise<PdfMetadata> {
  const { document, close } = await loadPdfDocument(file, signal);
  try {
    // PDF.js reports permissions only for documents with an Encrypt dictionary.
    const encrypted = (await document.getPermissions()) !== null;
    return { pageCount: document.numPages, encrypted };
  } finally {
    await close();
  }
}
