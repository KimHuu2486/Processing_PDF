import { useState } from "react";

import { selectPdf, type SelectedPdf } from "./pdfInput";
import { useFileAdmission } from "./useFileAdmission";

/** The one PDF a tool works on, and how it gets there. */
export function usePdfSource(onOpened?: (source: SelectedPdf) => void) {
  const [source, setSource] = useState<SelectedPdf | null>(null);
  const admission = useFileAdmission({
    kind: "pdf",
    parse: selectPdf,
    onAccepted: ([opened]) => {
      setSource(opened);
      onOpened?.(opened);
    },
  });
  return {
    source,
    admission,
    close() {
      admission.reset();
      setSource(null);
    },
  };
}
