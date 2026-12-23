import type { PDFDocumentProxy } from "pdfjs-dist";

import { NumberField } from "../../ui/primitives/NumberField";
import { PlacedPage, PreviewPaper } from "../shared/PagePreview";
import { usePageSize } from "../shared/usePageSize";
import type { Cell, Sheet } from "./sheetLayout";

interface CellPageProps {
  document: PDFDocumentProxy;
  page: number;
  cell: Cell;
  sheet: Sheet;
  width: number;
}

/** A page scaled to fit and centred in its cell, as the operations place it. */
function CellPage({ document, page, cell, sheet, width }: CellPageProps) {
  const size = usePageSize(document, page);
  if (!size) return null;
  const scale = Math.min(cell.width / size.width, cell.height / size.height);
  return (
    <PlacedPage
      document={document}
      page={page}
      size={size}
      width={width}
      placement={{
        width: sheet.width,
        height: sheet.height,
        scale,
        left: cell.x + (cell.width - scale * size.width) / 2,
        bottom: cell.y + (cell.height - scale * size.height) / 2,
      }}
    />
  );
}

export interface SheetPreviewProps {
  document: PDFDocumentProxy;
  sheets: readonly Sheet[];
  /** One-based. */
  current: number;
  onChange: (sheet: number) => void;
  label: string;
  /** Shows where the paper is folded. */
  isFolded?: boolean;
}

export function SheetPreview({ document, sheets, current, onChange, label, isFolded }: SheetPreviewProps) {
  const shown = Math.min(current, sheets.length);
  const sheet = sheets[shown - 1];
  return (
    <div className="grid min-w-0 gap-3">
      <PreviewPaper size={sheet}>
        {(width) => (
          <>
            {sheet.places.map(
              ({ pageIndex, cell }) =>
                pageIndex !== undefined && (
                  <CellPage
                    key={pageIndex}
                    document={document}
                    page={pageIndex + 1}
                    cell={cell}
                    sheet={sheet}
                    width={width}
                  />
                ),
            )}
            {isFolded && <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-select" />}
          </>
        )}
      </PreviewPaper>
      {sheets.length > 1 && (
        <div className="mx-auto w-full max-w-60">
          <NumberField
            label={label}
            value={shown}
            min={1}
            max={sheets.length}
            allowDecimals={false}
            onChange={onChange}
          />
        </div>
      )}
    </div>
  );
}
