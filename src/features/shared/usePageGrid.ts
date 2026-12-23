import { useCallback, useState } from "react";

import type { SelectedPdf } from "./pdfInput";
import { useMainFocus } from "./useMainFocus";
import { usePdfDocument } from "./usePdfDocument";
import { usePdfSource } from "./usePdfSource";

/** The open PDF of a page grid screen, with what the grid learns while it draws the pages. */
export function usePageGrid(onOpened: (source: SelectedPdf) => void) {
  const [aspects, setAspects] = useState<Readonly<Record<number, number>>>({});
  const { source, admission, close } = usePdfSource((opened) => {
    setAspects({});
    onOpened(opened);
  });
  const { document, error } = usePdfDocument(source?.file ?? null);
  useMainFocus(source);

  const learnAspect = useCallback(
    (pageIndex: number, aspect: number) =>
      setAspects((known) => (known[pageIndex] === aspect ? known : { ...known, [pageIndex]: aspect })),
    [],
  );
  return { source, admission, close, document, error, aspects, learnAspect };
}

export type PageGridInput = ReturnType<typeof usePageGrid>;
