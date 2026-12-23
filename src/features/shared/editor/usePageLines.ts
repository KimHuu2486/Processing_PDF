import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useState } from "react";

import { type PageLine, readPageLines } from "./pageLines";

/** The text of a page while a tool needs it. Null until it is read; a page that cannot be read has none. */
export function usePageLines(document: PDFDocumentProxy | null, pageNumber: number, isNeeded: boolean): readonly PageLine[] | null {
  const [read, setRead] = useState<{ document: PDFDocumentProxy; pageNumber: number; lines: readonly PageLine[] } | null>(null);
  const isRead = read?.document === document && read?.pageNumber === pageNumber;
  useEffect(() => {
    if (!document || !isNeeded || isRead) return;
    let isCurrent = true;
    document
      .getPage(pageNumber)
      .then((page) => readPageLines(page))
      .catch(() => [])
      .then((lines) => {
        if (isCurrent) setRead({ document, pageNumber, lines });
      });
    return () => {
      isCurrent = false;
    };
  }, [document, pageNumber, isNeeded, isRead]);
  return isRead ? read!.lines : null;
}
