import { selectPdf, type SelectedPdf } from "./pdfInput";
import { useOpenFiles } from "./useOpenFiles";

/** PDF files that open here. `onSource` runs when the first one changes. */
export const usePdfFiles = (onSource?: (source: SelectedPdf) => void) =>
  useOpenFiles<SelectedPdf>({ kind: "pdf", parse: selectPdf, onSource });
