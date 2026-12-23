// Free of the PDF engine: the preview uses the same maths as the operations.
import type { PageMarginsInput, ResizePagesInput } from "./operation";

/** Rounding must not report a page of the same size as cut off. */
const TOLERANCE = 0.5;
/** Content smaller than this share of its size is not readable. */
const MIN_SCALE = 0.1;

interface Size {
  readonly width: number;
  readonly height: number;
}

/** The new page and where the old one lies on it, from the lower left corner. */
export interface Fit extends Size {
  readonly scale: number;
  readonly left: number;
  readonly bottom: number;
}

export function fitOnPaper(
  page: Size,
  { size, orientation, content }: Pick<ResizePagesInput, "size" | "orientation" | "content">,
): Fit & { readonly isCutOff: boolean } {
  const [short, long] = [size.width, size.height].sort((a, b) => a - b);
  const isLandscape = orientation === "auto" ? page.width > page.height : orientation === "landscape";
  const [width, height] = isLandscape ? [long, short] : [short, long];
  const scale = content === "fit" ? Math.min(width / page.width, height / page.height) : 1;
  return {
    width,
    height,
    scale,
    left: (width - scale * page.width) / 2,
    bottom: (height - scale * page.height) / 2,
    isCutOff: scale * page.width > width + TOLERANCE || scale * page.height > height + TOLERANCE,
  };
}

/** Null if the margins leave no readable content. */
export function addMargins(
  { width, height }: Size,
  { margins: { top, right, bottom, left }, mode }: Pick<PageMarginsInput, "margins" | "mode">,
): Fit | null {
  if (mode === "expand") return { width: width + left + right, height: height + top + bottom, scale: 1, left, bottom };
  const [freeWidth, freeHeight] = [width - left - right, height - top - bottom];
  const scale = Math.min(freeWidth / width, freeHeight / height);
  if (!(scale >= MIN_SCALE)) return null;
  return {
    width,
    height,
    scale,
    left: left + (freeWidth - scale * width) / 2,
    bottom: bottom + (freeHeight - scale * height) / 2,
  };
}
