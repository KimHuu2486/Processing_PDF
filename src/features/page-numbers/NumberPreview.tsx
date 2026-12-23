import type { PageNumberPosition } from "../../pdf/types";
import { useI18n } from "../../platform/i18n";
import { useElementSize } from "../../ui/lib/useElementSize";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { PdfPageCanvas } from "../shared/pdfPreview";
import { usePageSize } from "../shared/usePageSize";
import { usePdfDocument } from "../shared/usePdfDocument";

const MAX_WIDTH = 360;
const MAX_HEIGHT = 420;

export interface NumberPreviewProps {
  file: File;
  page: number;
  /** Null for a page that gets no number. */
  number: number | null;
  position: PageNumberPosition;
  /** In points, as is the margin. */
  fontSize: number;
  margin: number;
}

/** A page with its number drawn at the size and place it has in the result. */
export function NumberPreview({ file, page, number, position, fontSize, margin }: NumberPreviewProps) {
  const { text } = useI18n();
  const { document, error } = usePdfDocument(file);
  const size = usePageSize(document, page);
  const [measure, space] = useElementSize();

  if (error) return <StatusLine tone="error" text={text(error)} />;

  const aspect = size ? size.width / size.height : 210 / 297;
  const width = Math.floor(Math.min(space.width, MAX_WIDTH, MAX_HEIGHT * aspect));
  const [vertical, horizontal] = position.split("-");
  return (
    <div ref={measure} className="flex min-w-0 justify-center">
      <div className="relative bg-white ring-1 ring-border" style={{ width, aspectRatio: aspect }}>
        {document && (
          <PdfPageCanvas
            document={document}
            pageNumber={page}
            maxWidth={width}
            className="size-full! shadow-none"
          />
        )}
        {size && number !== null && (
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${size.width} ${size.height}`}
            className="pointer-events-none absolute inset-0 size-full"
          >
            <text
              x={{ left: margin, center: size.width / 2, right: size.width - margin }[horizontal]}
              y={vertical === "top" ? margin + fontSize : size.height - margin}
              fontSize={fontSize}
              fontFamily="Helvetica, Arial, sans-serif"
              textAnchor={{ left: "start", center: "middle", right: "end" }[horizontal] as "start" | "middle" | "end"}
              fill="#1f1f24"
            >
              {number}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}
