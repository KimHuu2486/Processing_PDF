import { type RgbColor, rgbFromHex } from "../../pdf/color";
import type { Box, Point } from "../shared/editor/boxMath";
import { boundsOf, type Quad } from "../shared/editor/pageLines";
import type { EditorObject } from "../shared/editor/useEditorObjects";
import { NOTE_SIZE } from "./markGeometry";
import type { AnnotateInput, AnnotationShape, ChangedAnnotation, NewAnnotation, ReportedAnnotation } from "./operation";

export type Markup = "highlight" | "underline" | "strikeout";
export const MARKUPS: readonly Markup[] = ["highlight", "underline", "strikeout"];

export interface Style {
  /** `#rrggbb` */
  readonly color: string;
  /** From 0 to 1. */
  readonly opacity: number;
  /** In points; only drawings use it. */
  readonly thickness: number;
}

/** Points are shares of the box, so that they follow when it moves or changes its size. */
export type Mark = EditorObject &
  Style & {
    readonly contents: string;
    /** The annotation of the file that this is. */
    readonly source: ReportedAnnotation | null;
  } & (
    | { readonly kind: Markup; readonly quads: readonly Quad[] }
    | { readonly kind: "ink"; readonly strokes: readonly (readonly Point[])[] }
    | { readonly kind: "note" }
    /** A kind of the file that this tool shows but does not draw. */
    | { readonly kind: "other" }
  );

/** Room around a drawing, so that a level line can be grabbed too. */
const INK_PADDING = 5;
export const INK_MINIMUM = 2 * INK_PADDING;

const toShare = (box: Box) => ({ x, y }: Point): Point => ({ x: (x - box.x) / box.width, y: (y - box.y) / box.height });
const fromShare = (box: Box) => ({ x, y }: Point): Point => ({ x: box.x + x * box.width, y: box.y + y * box.height });
const mapQuad = (quad: Quad, map: (point: Point) => Point) => quad.map(map) as unknown as Quad;

const hexOf = (color: RgbColor) => `#${color.map((value) => Math.round(value * 255).toString(16).padStart(2, "0")).join("")}`;

const inkBox = (strokes: readonly (readonly Point[])[]): Box => {
  const { x, y, width, height } = boundsOf(strokes.flat());
  return { x: x - INK_PADDING, y: y - INK_PADDING, width: width + INK_MINIMUM, height: height + INK_MINIMUM };
};

/** Box and shares of a shape that is given in points of the page. */
export function placeQuads(quads: readonly Quad[]) {
  const box = boundsOf(quads.flat());
  return { box, quads: quads.map((quad) => mapQuad(quad, toShare(box))) };
}
export function placeStrokes(strokes: readonly (readonly Point[])[]) {
  const box = inkBox(strokes);
  return { box, strokes: strokes.map((points) => points.map(toShare(box))) };
}
export const strokesOf = ({ box, strokes }: Extract<Mark, { kind: "ink" }>) => strokes.map((points) => points.map(fromShare(box)));

export const areaQuad = ({ x, y, width, height }: Box): Quad =>
  [{ x, y }, { x: x + width, y }, { x, y: y + height }, { x: x + width, y: y + height }];

export function shapeOfMark(mark: Mark): AnnotationShape | null {
  const { box, opacity, thickness } = mark;
  const color = rgbFromHex(mark.color);
  switch (mark.kind) {
    case "other":
      return null;
    case "note":
      return { kind: "note", at: { x: box.x, y: box.y }, color };
    case "ink":
      return { kind: "ink", strokes: strokesOf(mark), color, thickness, opacity };
    default:
      return { kind: mark.kind, quads: mark.quads.map((quad) => mapQuad(quad, fromShare(box))), color, opacity };
  }
}

export function markOf(source: ReportedAnnotation): Mark {
  const { id, pageIndex, shape, contents, x, y, width, height } = source;
  const base = {
    id: `file-${id}`, pageIndex, source, contents, color: shape ? hexOf(shape.color) : "#000000",
    opacity: shape && "opacity" in shape ? shape.opacity : 1, thickness: shape?.kind === "ink" ? shape.thickness : 1,
  };
  if (!shape) return { ...base, kind: "other", box: { x, y, width: Math.max(width, 1), height: Math.max(height, 1) } };
  if (shape.kind === "note") return { ...base, kind: "note", box: { ...shape.at, width: NOTE_SIZE, height: NOTE_SIZE } };
  if (shape.kind === "ink") return { ...base, kind: "ink", ...placeStrokes(shape.strokes) };
  return { ...base, kind: shape.kind, ...placeQuads(shape.quads) };
}

/** True if the drawing in the file is no longer right. */
export function isRedrawn(mark: Mark): boolean {
  if (!mark.source) return true;
  const original = markOf(mark.source);
  return (["color", "opacity", "thickness"] as const).some((key) => mark[key] !== original[key]) ||
    (["x", "y", "width", "height"] as const).some((side) => mark.box[side] !== original.box[side]);
}

/** What the operation has to do so that the file looks like the screen. */
export function changesOf(marks: readonly Mark[], existing: readonly ReportedAnnotation[]): Pick<AnnotateInput, "added" | "changed" | "removed"> {
  const added: NewAnnotation[] = [];
  const changed: ChangedAnnotation[] = [];
  for (const mark of marks) {
    const { source, pageIndex, contents } = mark;
    const shape = isRedrawn(mark) ? shapeOfMark(mark) : null;
    if (!source) {
      if (shape) added.push({ pageIndex, shape, contents });
      continue;
    }
    const hasComment = contents !== source.contents;
    if (shape || hasComment) changed.push({ id: source.id, ...(shape ? { shape } : {}), ...(hasComment ? { contents } : {}) });
  }
  const kept = new Set(marks.map(({ source }) => source?.id));
  return { added, changed, removed: existing.map(({ id }) => id).filter((id) => !kept.has(id)) };
}

/**
 * Annotations of the file that the picture of the page leaves out: the changed and removed ones,
 * and notes, which PDF.js does not draw upright on turned pages.
 */
export function hiddenIds(marks: readonly Mark[], existing: readonly ReportedAnnotation[], pageIndex: number): string {
  const byId = new Map(marks.map((mark) => [mark.source?.id, mark]));
  return existing
    .filter((source) => {
      if (source.pageIndex !== pageIndex) return false;
      const mark = byId.get(source.id);
      return !mark || mark.kind === "note" || isRedrawn(mark);
    })
    .flatMap(({ canvasId }) => canvasId ?? [])
    .join(" ");
}

/** What a kind of the file is called, without the names of the standard. */
export function kindOf(mark: Mark): Exclude<Mark["kind"], "other"> | "text-box" | "shape" | "stamp" | "file" | "other" {
  if (mark.kind !== "other") return mark.kind;
  switch (mark.source?.type) {
    case "Highlight": return "highlight";
    case "Underline": case "Squiggly": return "underline";
    case "StrikeOut": return "strikeout";
    case "Ink": return "ink";
    case "Text": return "note";
    case "FreeText": return "text-box";
    case "Square": case "Circle": case "Line": case "Polygon": case "PolyLine": return "shape";
    case "Stamp": return "stamp";
    case "FileAttachment": return "file";
    default: return "other";
  }
}
