import { isRgbColor, type RgbColor } from "../../pdf/color";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type SignMessages = typeof import("./messages.vi").default;
export const message = messagesOf<SignMessages>();

/**
 * Height of a line of text, and of its baseline below the top, as shares of the text size.
 * Browsers put the baseline of this font at the same height, so the preview matches.
 */
export const TEXT_LINE = { height: 1.35, baseline: 1.0425 } as const;

interface MarkPlace {
  /** Zero-based. */
  readonly pageIndex: number;
  /** In points from the top left corner of the page as displayed. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type SignMark = MarkPlace &
  (
    /** A picture of a signature, by its position in `images`. */
    | { readonly kind: "image"; readonly image: number }
    /** Lines are separated by line breaks. The height of the box sets the size of the text. */
    | { readonly kind: "text"; readonly text: string; readonly color: RgbColor }
  );

/** Puts pictures and text on pages. This is not a digital signature. */
export interface SignInput {
  readonly file: InputFile;
  /** JPG or PNG. Stored once, however many marks use it. */
  readonly images: readonly InputFile[];
  readonly marks: readonly SignMark[];
  readonly outputName: string;
}

const MAX_MARKS = 5000;

export const signOperation = operationRef<SignInput>("sign", ({ images, marks }) => {
  if (marks.length === 0) throw invalidInput(message("sign.error.nothing"));
  if (marks.length > MAX_MARKS) throw invalidInput(message("sign.error.too-many", { max: MAX_MARKS }));
  for (const mark of marks) {
    const { x, y, width, height } = mark;
    const isPlaced = [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0;
    const isKnown = mark.kind === "image" ? images[mark.image] !== undefined : mark.text.trim() !== "" && isRgbColor(mark.color);
    if (!isPlaced || !isKnown) throw invalidInput(message("sign.error.mark"));
  }
});
