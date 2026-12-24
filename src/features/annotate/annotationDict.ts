import {
  PDFArray, type PDFContext, PDFDict, PDFHexString, PDFName, PDFNumber, type PDFObject, type PDFPage, PDFRef, PDFString,
} from "@cantoo/pdf-lib";

import { type FoundAnnotation, pointToDisplayed, pointToPage } from "../../pdf/annotationEdits";
import { decodeText } from "../../pdf/bookmarks";
import { type RgbColor, rgbFromHex } from "../../pdf/color";
import { createForm } from "../../pdf/pageContent";
import { displayedToFrame } from "../../pdf/pageFrame";
import { resolve } from "../../pdf/pageResources";
import { type Point } from "../shared/editor/boxMath";
import { boundsOf, type Quad } from "../shared/editor/pageLines";
import { lineOfQuad, NOTE_INK, NOTE_LINES, NOTE_OUTLINE, NOTE_SIZE, smoothStroke } from "./markGeometry";
import type { AnnotationShape } from "./operation";

const name = (value: string) => PDFName.of(value);
const num = (value: number) => Number(value.toFixed(4)).toString();
const PRINT = 4;
/** Readers show notes at a fixed size and upright on turned pages, held at their upper left corner. */
const NOTE_FLAGS = PRINT | 8 | 16;
const [READ_ONLY, LOCKED] = [64, 128];

export const SUBTYPES = { highlight: "Highlight", underline: "Underline", strikeout: "StrikeOut", ink: "Ink", note: "Text" } as const;

/** Points of the page per point on screen, which differ only on pages with a unit of their own. */
const unitOf = (page: PDFPage) => displayedToFrame(page, { x: 0, y: 0, width: 1, height: 1 }).width;

const paint = (color: RgbColor, operator: "rg" | "RG") => `${color.map(num).join(" ")} ${operator}`;

/** Drawing operators in page coordinates, and every point that the drawing reaches without its line width. */
function drawingOf(page: PDFPage, shape: AnnotationShape): { operators: string[]; reached: Point[]; margin: number } {
  const unit = unitOf(page);
  const reached: Point[] = [];
  const at = (point: Point) => {
    const placed = pointToPage(page, point);
    reached.push(placed);
    return `${num(placed.x)} ${num(placed.y)}`;
  };
  switch (shape.kind) {
    case "highlight":
      // One path, so that pieces which touch do not get darker.
      return {
        operators: [
          paint(shape.color, "rg"),
          ...shape.quads.map(([a, b, c, d]) => `${at(a)} m ${at(b)} l ${at(d)} l ${at(c)} l h`),
          "f",
        ],
        reached, margin: 0,
      };
    case "underline":
    case "strikeout": {
      const { kind } = shape;
      const lines = shape.quads.map((quad) => lineOfQuad(quad, kind));
      return {
        operators: [
          paint(shape.color, "RG"),
          ...lines.map(({ from, to, thickness }) => `${num(thickness * unit)} w ${at(from)} m ${at(to)} l S`),
        ],
        reached, margin: (Math.max(...lines.map(({ thickness }) => thickness)) * unit) / 2,
      };
    }
    case "ink":
      return {
        operators: [
          `${paint(shape.color, "RG")} ${num(shape.thickness * unit)} w 1 J 1 j`,
          ...shape.strokes.map((points) => {
            const { start, curves, end } = smoothStroke(points);
            let from = start;
            const parts = [`${at(start)} m`];
            for (const { control, to } of curves) {
              // PDF has cubic curves only.
              const towards = (point: Point): Point => ({ x: point.x + (control.x - point.x) * 2 / 3, y: point.y + (control.y - point.y) * 2 / 3 });
              parts.push(`${at(towards(from))} ${at(towards(to))} ${at(to)} c`);
              from = to;
            }
            return `${parts.join(" ")} ${at(end)} l S`;
          }),
        ],
        reached, margin: (shape.thickness * unit) / 2,
      };
    case "note": {
      // Upright in the page itself: readers turn it with the page and back again.
      const corner = pointToPage(page, shape.at);
      const place = ({ x, y }: Point) => `${num(corner.x + x * unit)} ${num(corner.y - y * unit)}`;
      const [first, ...rest] = NOTE_OUTLINE;
      return {
        operators: [
          `${paint(shape.color, "rg")} ${paint(rgbFromHex(NOTE_INK), "RG")} ${num(unit)} w 1 j`,
          `${place(first)} m ${rest.map((point) => `${place(point)} l`).join(" ")} h B`,
          ...NOTE_LINES.map(([from, to]) => `${place(from)} m ${place(to)} l S`),
        ],
        reached, margin: unit / 2,
      };
    }
  }
}

function rectOf(page: PDFPage, shape: AnnotationShape, reached: readonly Point[], margin: number): [number, number, number, number] {
  if (shape.kind === "note") {
    const { x, y } = pointToPage(page, shape.at);
    const side = NOTE_SIZE * unitOf(page);
    return [x, y - side, x + side, y];
  }
  const { x, y, width, height } = boundsOf(reached);
  const room = margin + 0.5;
  return [x - room, y - room, x + width + room, y + height + room];
}

/** Writes how an annotation looks: its geometry, and the drawing that every reader shows. */
export function setShape(page: PDFPage, dict: PDFDict, shape: AnnotationShape): void {
  const { context } = page.doc;
  const { operators, reached, margin } = drawingOf(page, shape);
  const rect = rectOf(page, shape, reached, margin);
  const opacity = shape.kind === "note" ? 1 : shape.opacity;
  // Multiplied like ink of a marker, so that text under it stays as dark as it was.
  const state = context.obj({ Type: "ExtGState", ca: opacity, CA: opacity, BM: shape.kind === "highlight" ? "Multiply" : "Normal" });
  const appearance = createForm(
    context,
    [new TextEncoder().encode(`q /GS0 gs\n${operators.join("\n")}\nQ`)],
    context.obj({ ExtGState: { GS0: state } }),
    rect,
  );
  dict.set(name("Rect"), context.obj(rect));
  dict.set(name("C"), context.obj([...shape.color]));
  dict.set(name("AP"), context.obj({ N: appearance }));
  for (const key of ["AS", "RD", "BE", "Border", "BS", "QuadPoints", "InkList"]) dict.delete(name(key));
  if (opacity < 1) dict.set(name("CA"), PDFNumber.of(opacity));
  else dict.delete(name("CA"));
  const flat = (points: readonly Point[]) => points.flatMap((point) => {
    const { x, y } = pointToPage(page, point);
    return [x, y];
  });
  if (shape.kind === "ink") {
    dict.set(name("InkList"), context.obj(shape.strokes.map(flat)));
    dict.set(name("BS"), context.obj({ W: shape.thickness * unitOf(page), S: "S" }));
  } else if (shape.kind !== "note") {
    // The order that Acrobat writes and every reader understands, not the one in the standard.
    dict.set(name("QuadPoints"), context.obj(shape.quads.flatMap(flat)));
  }
}

const setDate = (dict: PDFDict, key: string) => dict.set(name(key), PDFString.fromDate(new Date()));

export function setContents(dict: PDFDict, contents: string): void {
  if (contents) dict.set(name("Contents"), PDFHexString.fromText(contents));
  else dict.delete(name("Contents"));
  // A formatted copy of the old comment, which some readers would show instead.
  dict.delete(name("RC"));
}

export const touch = (dict: PDFDict) => setDate(dict, "M");

export function addAnnotation(page: PDFPage, shape: AnnotationShape, contents: string, author: string): void {
  const { context } = page.doc;
  const dict = context.obj({ Type: "Annot", Subtype: SUBTYPES[shape.kind], F: shape.kind === "note" ? NOTE_FLAGS : PRINT });
  dict.set(name("P"), page.ref);
  dict.set(name("NM"), PDFString.of(crypto.randomUUID()));
  if (shape.kind === "note") dict.set(name("Name"), name("Comment"));
  if (author.trim()) dict.set(name("T"), PDFHexString.fromText(author.trim()));
  setShape(page, dict, shape);
  setContents(dict, contents);
  setDate(dict, "CreationDate");
  touch(dict);
  page.node.addAnnot(context.register(dict));
}

const get = (context: PDFContext, dict: PDFDict, key: string) => resolve(context, dict.get(name(key)));

function numbersOf(context: PDFContext, value: PDFObject | undefined): number[] {
  const list = resolve(context, value);
  const numbers = list instanceof PDFArray ? list.asArray().map((item) => resolve(context, item)) : [];
  return numbers.every((item) => item instanceof PDFNumber) ? numbers.map((item) => (item as PDFNumber).asNumber()) : [];
}

const pairs = (numbers: readonly number[]): Point[] =>
  Array.from({ length: Math.floor(numbers.length / 2) }, (_, index) => ({ x: numbers[2 * index], y: numbers[2 * index + 1] }));

/** Files list the corners row by row or round the edge, and start at the top or at the bottom. */
function orderQuad([a, b, c, d]: readonly Point[]): Quad {
  const along = { x: b.x - a.x, y: b.y - a.y };
  const isRound = along.x * (d.x - c.x) + along.y * (d.y - c.y) < 0;
  const [e, f] = isRound ? [d, c] : [c, d];
  const isTopFirst = along.x * (e.y - a.y) - along.y * (e.x - a.x) > 0;
  return isTopFirst ? [a, b, e, f] : [e, f, a, b];
}

/** Null if there is no colour, or one that this app does not write. */
function colorOf(numbers: readonly number[]): RgbColor | null {
  if (numbers.some((value) => value < 0 || value > 1)) return null;
  if (numbers.length === 1) return [numbers[0], numbers[0], numbers[0]];
  if (numbers.length === 3) return [numbers[0], numbers[1], numbers[2]];
  if (numbers.length !== 4) return null;
  const [cyan, magenta, yellow, black] = numbers;
  return [cyan, magenta, yellow].map((value) => (1 - value) * (1 - black)) as unknown as RgbColor;
}

/** Where the picture of a note starts on screen, from the corners of its place in the page. */
export function noteCorner(page: PDFPage, [a, b]: readonly Point[]): Point {
  return pointToDisplayed(page, { x: Math.min(a.x, b.x), y: Math.max(a.y, b.y) });
}

/** The parts of an annotation that this app can write again, or null for other kinds and for broken ones. */
export function shapeOf({ page, dict, kind }: FoundAnnotation): AnnotationShape | null {
  const { context } = page.doc;
  const rect = pairs(numbersOf(context, dict.get(name("Rect"))));
  const color = colorOf(numbersOf(context, dict.get(name("C"))));
  if (rect.length !== 2) return null;
  const shown = (points: readonly Point[]) => points.map((point) => pointToDisplayed(page, point));
  const alpha = get(context, dict, "CA");
  const opacity = alpha instanceof PDFNumber && alpha.asNumber() > 0 && alpha.asNumber() <= 1 ? alpha.asNumber() : 1;
  const type = (Object.keys(SUBTYPES) as (keyof typeof SUBTYPES)[]).find((key) => SUBTYPES[key] === kind);
  if (type === "note") {
    return { kind: "note", at: noteCorner(page, rect), color: color ?? [1, 0.88, 0.4] };
  }
  if (!type || !color) return null;
  if (type === "ink") {
    const list = get(context, dict, "InkList");
    const strokes = (list instanceof PDFArray ? list.asArray() : []).map((item) => shown(pairs(numbersOf(context, item))));
    const style = get(context, dict, "BS");
    const width = style instanceof PDFDict ? get(context, style, "W") : undefined;
    const border = numbersOf(context, dict.get(name("Border")));
    const thickness = (width instanceof PDFNumber ? width.asNumber() : border[2] ?? 1) / unitOf(page);
    return thickness > 0 && strokes.length > 0 && strokes.every((points) => points.length > 0)
      ? { kind: "ink", strokes, color, thickness, opacity }
      : null;
  }
  const points = shown(pairs(numbersOf(context, dict.get(name("QuadPoints")))));
  if (points.length === 0 || points.length % 4 !== 0) return null;
  const quads = Array.from({ length: points.length / 4 }, (_, index) => orderQuad(points.slice(4 * index, 4 * index + 4)));
  return { kind: type, quads, color, opacity };
}

export const textOf = (page: PDFPage, dict: PDFDict, key: "Contents" | "T"): string =>
  (decodeText(get(page.doc.context, dict, key)) ?? "").replace(/\r\n?/g, "\n");

/** Links and form fields have tools of their own, and pop-ups only show the text of others. */
const NOT_LISTED = new Set(["Link", "Widget", "Popup", ""]);

export const isAnnotation = ({ kind }: FoundAnnotation): boolean => !NOT_LISTED.has(kind);

export function isLocked({ page, dict }: FoundAnnotation): boolean {
  const flags = get(page.doc.context, dict, "F");
  return flags instanceof PDFNumber && (flags.asNumber() & (READ_ONLY | LOCKED)) !== 0;
}

/** Replies and state notes by the annotation that they belong to, at any depth. */
export function repliesOf(annotations: readonly FoundAnnotation[]): (annotation: FoundAnnotation) => FoundAnnotation[] {
  const byParent = new Map<PDFDict, FoundAnnotation[]>();
  for (const annotation of annotations) {
    const parent = get(annotation.page.doc.context, annotation.dict, "IRT");
    if (parent instanceof PDFDict) byParent.set(parent, [...(byParent.get(parent) ?? []), annotation]);
  }
  return (annotation) => {
    const found = new Set<FoundAnnotation>();
    const pending = [annotation];
    while (pending.length > 0) {
      for (const reply of byParent.get(pending.pop()!.dict) ?? []) {
        if (reply === annotation || found.has(reply)) continue;
        found.add(reply);
        pending.push(reply);
      }
    }
    return [...found];
  };
}

/** Answers to something else on the list, which its author wrote as an annotation of their own. */
export const isReply = ({ page, dict }: FoundAnnotation): boolean => dict.get(name("IRT")) instanceof PDFRef && get(page.doc.context, dict, "IRT") instanceof PDFDict;

