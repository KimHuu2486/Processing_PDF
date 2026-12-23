import type {
  CropMargins,
  PageRotation,
} from "./types";
import { coreMessage } from "../platform/messages";
import { invalidInput, MIN_CROP_SIZE_POINTS, validateCropMargins } from "./validation";

export interface PdfBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function normalizeRotation(angle: number): PageRotation {
  const normalized = ((Math.round(angle / 90) * 90) % 360 + 360) % 360;
  return normalized as PageRotation;
}

export function visualMarginsToPhysical(
  crop: CropMargins,
  rotation: PageRotation,
): CropMargins {
  validateCropMargins(crop);
  switch (rotation) {
    case 0:
      return { ...crop };
    case 90:
      return {
        left: crop.top,
        top: crop.right,
        right: crop.bottom,
        bottom: crop.left,
      };
    case 180:
      return {
        left: crop.right,
        top: crop.bottom,
        right: crop.left,
        bottom: crop.top,
      };
    case 270:
      return {
        left: crop.bottom,
        top: crop.left,
        right: crop.top,
        bottom: crop.right,
      };
  }
}

export function normalizedCropToBox(
  box: PdfBox,
  crop: CropMargins,
  rotation: PageRotation,
): PdfBox {
  const physical = visualMarginsToPhysical(crop, rotation);
  const next = {
    x: box.x + box.width * physical.left,
    y: box.y + box.height * physical.bottom,
    width: box.width * (1 - physical.left - physical.right),
    height: box.height * (1 - physical.top - physical.bottom),
  };

  if (!isCropLargeEnough(next)) {
    throw invalidInput(coreMessage("core.error.crop-too-small"));
  }
  return next;
}

export function isCropLargeEnough({ width, height }: Pick<PdfBox, "width" | "height">): boolean {
  return width >= MIN_CROP_SIZE_POINTS && height >= MIN_CROP_SIZE_POINTS;
}
