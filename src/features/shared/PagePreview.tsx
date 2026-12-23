import type { PDFDocumentProxy } from "pdfjs-dist";
import type { ReactNode } from "react";

import { cn } from "../../lib/cn";
import { useI18n } from "../../platform/i18n";
import { useElementSize } from "../../ui/lib/useElementSize";
import { NumberField } from "../../ui/primitives/NumberField";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { PdfPageCanvas } from "./pdfPreview";
import { type PageSize, usePageSize } from "./usePageSize";
import { usePdfDocument } from "./usePdfDocument";

const MAX_WIDTH = 360;
const MAX_HEIGHT = 420;

export interface PreviewPaperProps {
  size: PageSize;
  maxWidth?: number;
  maxHeight?: number;
  /** Gets the width in screen pixels. Position content in shares of the paper. */
  children: (width: number) => ReactNode;
}

/** A sheet of paper that fits the screen. */
export function PreviewPaper({ size, maxWidth = MAX_WIDTH, maxHeight = MAX_HEIGHT, children }: PreviewPaperProps) {
  const [measure, space] = useElementSize();
  const aspect = size.width / size.height;
  const width = Math.floor(Math.min(space.width, maxWidth, maxHeight * aspect));
  return (
    <div ref={measure} className="flex min-w-0 justify-center">
      {/* Paper is white in both themes, so marks on it keep the blue of the light one. */}
      <div
        className="relative isolate overflow-hidden bg-white ring-1 ring-border [--select:#1f5fbf]"
        style={{ width, aspectRatio: aspect }}
      >
        {width > 0 && children(width)}
      </div>
    </div>
  );
}

/** Where a page lies on its paper, in points from the lower left corner. */
export interface PagePlacement extends PageSize {
  scale: number;
  left: number;
  bottom: number;
}

export interface PlacedPageProps {
  document: PDFDocumentProxy;
  page: number;
  size: PageSize;
  /** Paper with the page on it. */
  placement: PagePlacement;
  /** Width of the paper in screen pixels. */
  width: number;
  isTransparent?: boolean;
}

export function PlacedPage({ document, page, size, placement, width, isTransparent }: PlacedPageProps) {
  const share = (value: number, whole: number) => `${(100 * value) / whole}%`;
  const pageWidth = placement.scale * size.width;
  const isSmaller = pageWidth < placement.width - 1 || placement.scale * size.height < placement.height - 1;
  return (
    <div
      // The edge of the old page shows the margins and gaps around it.
      className={cn("absolute", isSmaller && "outline-1 outline-black/25 outline-dashed")}
      style={{
        left: share(placement.left, placement.width),
        bottom: share(placement.bottom, placement.height),
        width: share(pageWidth, placement.width),
        height: share(placement.scale * size.height, placement.height),
      }}
    >
      <PdfPageCanvas
        document={document}
        pageNumber={page}
        maxWidth={Math.max(1, Math.round((width * pageWidth) / placement.width))}
        isTransparent={isTransparent}
        className="size-full! max-w-none! shadow-none"
      />
    </div>
  );
}

/** Draws in points from the top left of the page. */
function Layer({ size, children }: { size: PageSize; children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${size.width} ${size.height}`}
      className="pointer-events-none absolute inset-0 size-full"
    >
      {children}
    </svg>
  );
}

export interface PagePreviewProps {
  file: File;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Said below the page number, such as "This page does not change". */
  help?: string;
  /** New paper around the page. Null keeps the page as it is. */
  place?: (size: PageSize) => PagePlacement | null;
  /** SVG over or under the page, in points from its top left. */
  over?: (size: PageSize) => ReactNode;
  under?: (size: PageSize) => ReactNode;
}

/** A page as it will be in the result, with a field that chooses the page. */
export function PagePreview({ file, page, pageCount, onPageChange, help, place, over, under }: PagePreviewProps) {
  const { t, text } = useI18n();
  const { document, error } = usePdfDocument(file);
  const size = usePageSize(document, page);

  if (error) return <StatusLine tone="error" text={text(error)} />;

  const shown = size ?? { width: 210, height: 297 };
  const placement = place?.(shown) ?? { ...shown, scale: 1, left: 0, bottom: 0 };
  return (
    <div className="grid min-w-0 gap-3">
      <PreviewPaper size={placement}>
        {(width) =>
          document &&
          size && (
            <>
              {under && <Layer size={placement}>{under(size)}</Layer>}
              <PlacedPage
                document={document}
                page={page}
                size={size}
                placement={placement}
                width={width}
                isTransparent={under !== undefined}
              />
              {over && <Layer size={placement}>{over(size)}</Layer>}
            </>
          )
        }
      </PreviewPaper>
      {(pageCount > 1 || help) && (
        <div className="mx-auto w-full max-w-60">
          {pageCount > 1 ? (
            <NumberField
              label={t("core.preview.choose-page")}
              value={page}
              min={1}
              max={pageCount}
              allowDecimals={false}
              onChange={onPageChange}
              help={help}
            />
          ) : (
            <p className="text-center text-sm text-text-2">{help}</p>
          )}
        </div>
      )}
    </div>
  );
}
