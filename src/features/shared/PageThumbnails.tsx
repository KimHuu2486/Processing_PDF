import type { PDFDocumentProxy } from "pdfjs-dist";

import { useI18n } from "../../platform/i18n";
import { LazyPdfPageCanvas } from "./pdfPreview";

export interface PageThumbnailsProps {
  document: PDFDocumentProxy | null;
  pageCount: number;
  current: number;
  onSelect: (page: number) => void;
}

/** The page list of the editor screens. Pages are drawn when they come near the window. */
export function PageThumbnails({ document, pageCount, current, onSelect }: PageThumbnailsProps) {
  const { t } = useI18n();
  return (
    <ol className="grid grid-cols-3 gap-3 md:grid-cols-5 lg:grid-cols-1">
      {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => (
        <li key={page} className="text-center text-xs text-text-2 tabular-nums">
          <button
            type="button"
            aria-label={t("core.preview.page", { page })}
            aria-current={page === current ? "page" : undefined}
            onClick={() => onSelect(page)}
            className="flex aspect-[3/4] w-full cursor-pointer items-center justify-center overflow-hidden rounded-sm bg-sunken ring-1 ring-border aria-[current]:ring-3 aria-[current]:ring-select"
          >
            {document && (
              <span aria-hidden="true" className="block w-full">
                <LazyPdfPageCanvas
                  document={document}
                  pageNumber={page}
                  maxWidth={96}
                  className="shadow-none"
                  placeholderClassName="min-h-24"
                />
              </span>
            )}
          </button>
          <span aria-hidden="true">{page}</span>
        </li>
      ))}
    </ol>
  );
}
