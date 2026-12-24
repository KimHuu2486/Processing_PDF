import { isRgbColor, type RgbColor } from "../../pdf/color";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type AnnotateMessages = typeof import("./messages.vi").default;
export const message = messagesOf<AnnotateMessages>();

/** In points from the top left corner of the page as displayed. */
interface Point {
  readonly x: number;
  readonly y: number;
}

/** Corners as the text reads: top left, top right, bottom left, bottom right. */
type Quad = readonly [Point, Point, Point, Point];

export type AnnotationShape =
  | { readonly kind: "highlight" | "underline" | "strikeout"; readonly quads: readonly Quad[]; readonly color: RgbColor; readonly opacity: number }
  | {
      readonly kind: "ink";
      readonly strokes: readonly (readonly Point[])[];
      readonly color: RgbColor;
      readonly thickness: number;
      readonly opacity: number;
    }
  /** A picture at a place that opens its text. */
  | { readonly kind: "note"; readonly at: Point; readonly color: RgbColor };

export interface NewAnnotation {
  /** Zero-based. */
  readonly pageIndex: number;
  readonly shape: AnnotationShape;
  /** The comment; may be empty. */
  readonly contents: string;
}

export interface ChangedAnnotation {
  /** As reported by `read-annotations`. */
  readonly id: string;
  /** Left out when only the comment changes; the look then stays exactly as it is. */
  readonly shape?: AnnotationShape;
  readonly contents?: string;
}

export interface AnnotateInput {
  readonly file: InputFile;
  readonly added: readonly NewAnnotation[];
  readonly changed: readonly ChangedAnnotation[];
  /** With their replies. */
  readonly removed: readonly string[];
  /** Name in new annotations; may be empty. */
  readonly author: string;
  readonly outputName: string;
}

const MAX_ANNOTATIONS = 5000;

const isPoint = ({ x, y }: Point) => Number.isFinite(x) && Number.isFinite(y);
const isShare = (value: number) => value > 0 && value <= 1;

export function isShape(shape: AnnotationShape): boolean {
  if (!isRgbColor(shape.color)) return false;
  switch (shape.kind) {
    case "note":
      return isPoint(shape.at);
    case "ink":
      return shape.strokes.length > 0 && shape.strokes.every((points) => points.length > 0 && points.every(isPoint)) &&
        Number.isFinite(shape.thickness) && shape.thickness > 0 && isShare(shape.opacity);
    default:
      return shape.quads.length > 0 && shape.quads.every((quad) => quad.length === 4 && quad.every(isPoint)) && isShare(shape.opacity);
  }
}

export const annotateOperation = operationRef<AnnotateInput>("annotate", ({ added, changed, removed }) => {
  if (added.length + changed.length + removed.length === 0) throw invalidInput(message("annotate.error.nothing"));
  if (added.length > MAX_ANNOTATIONS) throw invalidInput(message("annotate.error.too-many", { max: MAX_ANNOTATIONS }));
  if (![...added, ...changed].every(({ shape }) => !shape || isShape(shape))) throw invalidInput(message("annotate.error.shape"));
});

export interface ReportedAnnotation {
  readonly id: string;
  /** Its id in PDF.js, or null if PDF.js cannot be told to leave it out. */
  readonly canvasId: string | null;
  readonly pageIndex: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** As the file names it, such as "FreeText". */
  readonly type: string;
  /** Null for kinds that can only be shown, removed and given another comment. */
  readonly shape: AnnotationShape | null;
  /** False if the file leaves the drawing to the reader. Some readers then show nothing. */
  readonly hasLook: boolean;
  readonly contents: string;
  readonly author: string;
  /** Answers of others, which go when this goes. */
  readonly replies: readonly { readonly author: string; readonly contents: string }[];
  /** False when the comment is what the page shows, or when the file locks the annotation. */
  readonly canComment: boolean;
  /** The file asks not to change or remove it. */
  readonly isLocked: boolean;
}

/** Content of the JSON file that `read-annotations` returns. */
export interface AnnotationReport {
  readonly isSigned: boolean;
  readonly annotations: readonly ReportedAnnotation[];
}

export const readAnnotationsOperation = operationRef<{ readonly file: InputFile }>("read-annotations", () => {});
