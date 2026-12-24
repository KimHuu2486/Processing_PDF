import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useState } from "react";

export interface PageSize {
  width: number;
  height: number;
}

/** Size of a page as it is displayed, in points. The last known size while a page loads. */
export function usePageSize(document: PDFDocumentProxy | null, pageNumber: number): PageSize | null {
  const [loaded, setLoaded] = useState<{ document: PDFDocumentProxy; size: PageSize } | null>(null);
  useEffect(() => {
    if (!document) return;
    let isCurrent = true;
    document.getPage(pageNumber).then(
      (page) => {
        if (!isCurrent) return;
        const { width, height } = page.getViewport({ scale: 1 });
        setLoaded({ document, size: { width, height } });
      },
      // The canvas of the same page shows the problem.
      () => {},
    );
    return () => {
      isCurrent = false;
    };
  }, [document, pageNumber]);
  return loaded?.document === document ? loaded.size : null;
}
