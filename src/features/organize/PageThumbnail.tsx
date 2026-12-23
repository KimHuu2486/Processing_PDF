import type { PDFDocumentProxy } from "pdfjs-dist";
import { useCallback } from "react";

import { PdfPageCanvas } from "../shared/pdfPreview";

export interface PageThumbnailProps {
  document: PDFDocumentProxy;
  pageIndex: number;
  width: number;
  /** Width divided by height, known once the page is drawn. */
  onAspect: (pageIndex: number, aspect: number) => void;
}

/** A page of the grid. The tile around it has the accessible name. */
export function PageThumbnail({ document, pageIndex, width, onAspect }: PageThumbnailProps) {
  const onSize = useCallback(
    (size: { width: number; height: number }) => onAspect(pageIndex, size.width / size.height),
    [onAspect, pageIndex],
  );
  return (
    <span aria-hidden="true" className="block size-full">
      <PdfPageCanvas
        document={document}
        pageNumber={pageIndex + 1}
        maxWidth={Math.ceil(width)}
        onSize={onSize}
        className="size-full! shadow-none"
      />
    </span>
  );
}
