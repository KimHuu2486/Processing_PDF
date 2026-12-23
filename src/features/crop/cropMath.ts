import type { CropMargins } from "../../pdf/types";

export type Corner = "north-west" | "north-east" | "south-west" | "south-east";

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.max(minimum, Math.min(maximum, value));

// Keeps a microscopic safety margin so floating-point subtraction cannot
// produce a retained box just below the required physical dimensions.
const safeMinimum = (minimum: number) => Math.min(1, Math.max(0, minimum) + 1e-12);

export function clampCropMargins(
  crop: CropMargins,
  minimumWidth: number,
  minimumHeight: number,
): CropMargins {
  const width = safeMinimum(minimumWidth);
  const height = safeMinimum(minimumHeight);
  const left = clamp(crop.left, 0, Math.max(0, 1 - crop.right - width));
  const right = clamp(crop.right, 0, Math.max(0, 1 - left - width));
  const top = clamp(crop.top, 0, Math.max(0, 1 - crop.bottom - height));
  const bottom = clamp(crop.bottom, 0, Math.max(0, 1 - top - height));
  return { left, top, right, bottom };
}

/** Moves the kept area by fractions of the page. */
export function moveFrame(crop: CropMargins, dx: number, dy: number): CropMargins {
  const left = clamp(crop.left + dx, 0, crop.left + crop.right);
  const top = clamp(crop.top + dy, 0, crop.top + crop.bottom);
  // Rounding noise at an edge must not count as a margin.
  const opposite = (margin: number, moved: number) => (margin - moved < 1e-9 ? 0 : margin - moved);
  return {
    left,
    top,
    right: opposite(crop.right, left - crop.left),
    bottom: opposite(crop.bottom, top - crop.top),
  };
}

/** Moves one corner of the kept area. The opposite corner stays where it is. */
export function resizeFrame(
  crop: CropMargins,
  corner: Corner,
  dx: number,
  dy: number,
  minimum: { width: number; height: number },
): CropMargins {
  const limit = (opposite: number, size: number) => Math.max(0, 1 - opposite - safeMinimum(size));
  const next = { ...crop };
  if (corner.endsWith("west")) next.left = clamp(crop.left + dx, 0, limit(crop.right, minimum.width));
  else next.right = clamp(crop.right - dx, 0, limit(crop.left, minimum.width));
  if (corner.startsWith("north")) next.top = clamp(crop.top + dy, 0, limit(crop.bottom, minimum.height));
  else next.bottom = clamp(crop.bottom - dy, 0, limit(crop.top, minimum.height));
  return next;
}
