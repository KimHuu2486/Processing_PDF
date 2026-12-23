import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { useI18n } from "../../platform/i18n";
import { IconButton } from "../../ui/primitives/IconButton";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { useStrings } from "../../ui/uiContext";
import { PreviewPaper } from "./PagePreview";
import { PdfPageCanvas } from "./pdfPreview";
import { usePageSize, type PageSize } from "./usePageSize";
import { usePdfDocument } from "./usePdfDocument";

const A4 = { width: 210, height: 297 };

export interface PageViewProps {
  file: File | null;
  page: number;
  /** Adds previous and next buttons when the file has several pages. */
  onPageChange?: (page: number) => void;
  maxWidth?: number;
  maxHeight?: number;
  /** Drawn over the page, which it can measure in points. */
  children?: (size: PageSize) => ReactNode;
}

/** One page of a file, as large as the column allows, with what a tool draws over it. */
export function PageView({
  file,
  page,
  onPageChange,
  maxWidth,
  maxHeight,
  children,
}: PageViewProps) {
  const { text } = useI18n();
  const strings = useStrings();
  const { document, error } = usePdfDocument(file);
  const size = usePageSize(document, page);

  if (error) return <StatusLine tone="error" text={text(error)} />;

  const count = document?.numPages ?? 1;
  return (
    <div className="grid min-w-0 gap-1">
      <PreviewPaper size={size ?? A4} maxWidth={maxWidth} maxHeight={maxHeight}>
        {(width) => (
          <>
            {document && page <= count && (
              <PdfPageCanvas document={document} pageNumber={page} maxWidth={width} className="size-full! shadow-none" />
            )}
            {size && children?.(size)}
          </>
        )}
      </PreviewPaper>
      {onPageChange && count > 1 && (
        <div className="flex items-center justify-center">
          <IconButton
            label={strings.editor.previousPage}
            icon={ChevronLeft}
            isDisabled={page <= 1}
            onPress={() => onPageChange(page - 1)}
          />
          <span className="px-2 tabular-nums" role="status" aria-label={strings.editor.pageOf(page, count)}>
            {page} / {count}
          </span>
          <IconButton
            label={strings.editor.nextPage}
            icon={ChevronRight}
            isDisabled={page >= count}
            onPress={() => onPageChange(page + 1)}
          />
        </div>
      )}
    </div>
  );
}
