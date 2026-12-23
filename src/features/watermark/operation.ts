import { isRgbColor, type RgbColor } from "../../pdf/color";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type WatermarkMessages = typeof import("./messages.vi").default;
export const message = messagesOf<WatermarkMessages>();

export const MARK_POSITIONS = [
  "top-left", "top-center", "top-right",
  "middle-left", "center", "middle-right",
  "bottom-left", "bottom-center", "bottom-right",
] as const;
export type MarkPosition = (typeof MARK_POSITIONS)[number];

export type WatermarkMark =
  /** Lines are separated by line breaks. The size is in points. */
  | { readonly kind: "text"; readonly text: string; readonly fontSize: number; readonly color: RgbColor }
  /** A JPG or PNG. The width is a share of the page width, up to 1. */
  | { readonly kind: "image"; readonly image: InputFile; readonly width: number };

export type WatermarkPlacement =
  /** The margin is the distance to the page edge in points. */
  | { readonly kind: "single"; readonly position: MarkPosition; readonly margin: number }
  /** The gap between marks is in points. */
  | { readonly kind: "tile"; readonly gap: number };

export interface WatermarkInput {
  readonly file: InputFile;
  /** Zero-based. Every page when omitted. */
  readonly pageIndices?: readonly number[];
  readonly mark: WatermarkMark;
  readonly placement: WatermarkPlacement;
  /** Above 0, up to 1. */
  readonly opacity: number;
  /** Counterclockwise degrees as displayed, from -360 to 360. */
  readonly rotation: number;
  /** Opaque page content hides a mark that lies under it. */
  readonly layer: "over" | "under";
  readonly outputName: string;
}

const within = (value: number, minimum: number, maximum: number) => value >= minimum && value <= maximum;

function check(isValid: boolean): void {
  if (!isValid) throw invalidInput(message("watermark.error.settings"));
}

function checkPages(pageIndices: readonly number[] | undefined): void {
  if (pageIndices?.length === 0) throw invalidInput(message("watermark.error.no-pages"));
}

export const watermarkOperation = operationRef<WatermarkInput>(
  "watermark",
  ({ pageIndices, mark, placement, opacity, rotation, layer }) => {
    checkPages(pageIndices);
    check(opacity > 0 && opacity <= 1 && within(rotation, -360, 360) && ["over", "under"].includes(layer));
    if (mark.kind === "text") {
      if (!mark.text.trim()) throw invalidInput(message("watermark.error.empty-text"));
      check(within(mark.fontSize, 4, 400) && isRgbColor(mark.color));
    } else {
      check(mark.kind === "image" && within(mark.width, 0.01, 1));
    }
    if (placement.kind === "tile") check(within(placement.gap, 0, 1000));
    else check(placement.kind === "single" && MARK_POSITIONS.includes(placement.position) && within(placement.margin, 0, 1000));
  },
);

export interface PageBackgroundInput {
  readonly file: InputFile;
  /** Zero-based. Every page when omitted. */
  readonly pageIndices?: readonly number[];
  readonly background:
    | { readonly kind: "color"; readonly color: RgbColor }
    /** A JPG or PNG that covers the page, fits inside it or is stretched. */
    | { readonly kind: "image"; readonly image: InputFile; readonly fit: "cover" | "contain" | "stretch" };
  /** Above 0, up to 1. */
  readonly opacity: number;
  readonly outputName: string;
}

export const pageBackgroundOperation = operationRef<PageBackgroundInput>(
  "page-background",
  ({ pageIndices, background, opacity }) => {
    checkPages(pageIndices);
    check(opacity > 0 && opacity <= 1);
    if (background.kind === "color") check(isRgbColor(background.color));
    else check(background.kind === "image" && ["cover", "contain", "stretch"].includes(background.fit));
  },
);
