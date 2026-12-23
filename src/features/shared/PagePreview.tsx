import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { useI18n } from "../../platform/i18n";
import { useElementSize } from "../../ui/lib/useElementSize";
import { IconButton } from "../../ui/primitives/IconButton";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { useStrings } from "../../ui/uiContext";
import { PdfPageCanvas } from "./pdfPreview";
import { usePageSize, type PageSize } from "./usePageSize";
import { usePdfDocument } from "./usePdfDocument";

const A4_RATIO = 210 / 297;

export interface PagePreviewProps {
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
export function PagePreview({
  file,
  page,
  onPageChange,
  maxWidth = 360,
  maxHeight = 420,
  children,
}: PagePreviewProps) {
  const { text } = useI18n();
  const strings = useStrings();
  const { document, error } = usePdfDocument(file);
  const size = usePageSize(document, page);
  const [measure, space] = useElementSize();

  if (error) return <StatusLine tone="error" text={text(error)} />;

  const count = document?.numPages ?? 1;
  const ratio = size ? size.width / size.height : A4_RATIO;
  const width = Math.floor(Math.min(space.width, maxWidth, maxHeight * ratio));
  return (
    <div ref={measure} className="grid min-w-0 justify-items-center gap-1">
      <div className="relative isolate bg-white ring-1 ring-border" style={{ width, aspectRatio: ratio }}>
        {document && page <= count && (
          <PdfPageCanvas document={document} pageNumber={page} maxWidth={width} className="size-full! shadow-none" />
        )}
        {size && children?.(size)}
      </div>
      {onPageChange && count > 1 && (
        <div className="flex items-center">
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
