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

/** Size of the first page as displayed, in points. */
export async function readFirstPageSize(file: File, signal?: AbortSignal): Promise<{ width: number; height: number }> {
  const { document, close } = await loadPdfDocument(file, signal);
  try {
    const { width, height } = (await document.getPage(1)).getViewport({ scale: 1 });
    return { width, height };
  } finally {
    await close();
  }
}
