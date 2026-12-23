import { useEffect, useRef, useState } from "react";

import { PdfPageCanvas } from "./pdfPreview";
import { usePdfDocument } from "./usePdfDocument";

function FirstPage({ file }: { file: File }) {
  const { document } = usePdfDocument(file);
  if (!document) return null;
  return (
    <PdfPageCanvas document={document} pageNumber={1} maxWidth={120} className="size-full! object-contain" />
  );
}

/**
 * First page of a file, for the small box in a file row. The row already names the file, so it is
 * hidden from assistive technology. Files are opened only when their row comes near the window.
 */
export function PdfRowThumbnail({ file }: { file: File }) {
  const root = useRef<HTMLSpanElement>(null);
  const [isNear, setNear] = useState(() => typeof IntersectionObserver === "undefined");

  useEffect(() => {
    if (!root.current || isNear) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "240px" },
    );
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [isNear]);

  return (
    <span ref={root} aria-hidden="true" className="block size-full">
      {isNear && <FirstPage file={file} />}
    </span>
  );
}
