import { rgbFromHex } from "../../pdf/color";
import type { LinkTarget } from "../../pdf/links";
import type { InputFile } from "../../platform/job";
import { type Box, clamp, type Point, type Size } from "../shared/editor/boxMath";
import { boundsOf } from "../shared/editor/pageLines";
import { TEXT_LINE, wrapText } from "../shared/editor/textLayout";
import type { EditorObject } from "../shared/editor/useEditorObjects";
import { toInputFile } from "../shared/inputFile";
import type { ChangedLink, EditInput, EditMark, NewLink, ReportedLink, TextAlign } from "./operation";
import type { Picture } from "./picture";

/** Colours are `#rrggbb`, as colour fields write them. */
export interface TextObject extends EditorObject {
  readonly kind: "text";
  readonly text: string;
  readonly size: number;
  readonly color: string;
  readonly align: TextAlign;
  /** False while the box is as wide as its text. */
  readonly hasFixedWidth: boolean;
  readonly lines: readonly string[];
  /** Hides the line of the page that this text replaces. It stays when the text moves. */
  readonly cover: (Box & { readonly color: string }) | null;
}

export interface ShapeObject extends EditorObject {
  readonly kind: "rectangle" | "ellipse";
  readonly line: string | null;
  readonly fill: string | null;
  readonly thickness: number;
  readonly opacity: number;
}

type Start = "north-west" | "north-east" | "south-west" | "south-east";

export interface LineObject extends EditorObject {
  readonly kind: "line" | "arrow";
  /** Corner of the box in which the line starts. It ends in the opposite one. */
  readonly start: Start;
  readonly color: string;
  readonly thickness: number;
  readonly opacity: number;
}

export type LinkKind = "web" | "mail" | "page";

export interface LinkObject extends EditorObject {
  readonly kind: "link";
  /** Null for a link of the file that does something else. */
  readonly opens: LinkKind | null;
  readonly address: string;
  /** From 1. */
  readonly page: number;
  /** The link of the file that this is. */
  readonly source: ReportedLink | null;
}

export type Placed =
  | TextObject
  | ShapeObject
  | LineObject
  | LinkObject
  | (EditorObject & { readonly kind: "image"; readonly picture: Picture })
  | (EditorObject & { readonly kind: "cover"; readonly color: string });

/** Room around a line, so that a level one can be grabbed too. */
const LINE_PADDING = 6;
export const LINE_MINIMUM = 2 * LINE_PADDING;

export function lineBox(from: Point, to: Point, page: Size): { box: Box; start: Start } {
  const inside = ({ x, y }: Point): Point => ({
    x: clamp(x, LINE_PADDING, page.width - LINE_PADDING), y: clamp(y, LINE_PADDING, page.height - LINE_PADDING),
  });
  const [a, b] = [inside(from), inside(to)];
  const { x, y, width, height } = boundsOf([a, b]);
  return {
    box: { x: x - LINE_PADDING, y: y - LINE_PADDING, width: width + LINE_MINIMUM, height: height + LINE_MINIMUM },
    start: `${a.y <= b.y ? "north" : "south"}-${a.x <= b.x ? "west" : "east"}`,
  };
}

export function endsOf({ box, start }: Pick<LineObject, "box" | "start">): readonly [Point, Point] {
  const [left, right] = [box.x + LINE_PADDING, box.x + box.width - LINE_PADDING];
  const [top, bottom] = [box.y + LINE_PADDING, box.y + box.height - LINE_PADDING];
  const [isNorth, isWest] = [start.startsWith("north"), start.endsWith("west")];
  return [
    { x: isWest ? left : right, y: isNorth ? top : bottom },
    { x: isWest ? right : left, y: isNorth ? bottom : top },
  ];
}

export const isLevel = ({ box }: Pick<LineObject, "box">) => box.height <= LINE_MINIMUM + 0.5 || box.width <= LINE_MINIMUM + 0.5;

const OPPOSITE = { north: "south", south: "north", west: "east", east: "west" } as const;
/** Swaps the ends of a line, or only its height, which turns a rising line into a falling one. */
export function turn(start: Start, isMirrored: boolean): Start {
  const [vertical, horizontal] = start.split("-") as ["north" | "south", "west" | "east"];
  return `${OPPOSITE[vertical]}-${isMirrored ? horizontal : OPPOSITE[horizontal]}`;
}

/** A hand is not steady: what is nearly level or upright becomes so. */
export function straighten(from: Point, to: Point): Point {
  const [across, down] = [Math.abs(to.x - from.x), Math.abs(to.y - from.y)];
  if (down < across * 0.04) return { x: to.x, y: from.y };
  return across < down * 0.04 ? { x: from.x, y: to.y } : to;
}

type Measure = (line: string, size: number) => number;

/** Lines and box of a text at its place. `placeholder` sets the width of an empty one. */
export function layText<T extends Pick<TextObject, "text" | "size" | "box" | "hasFixedWidth">>(
  object: T, page: Size, measure: Measure, placeholder: string,
): T & { lines: readonly string[] } {
  const { text, size, box, hasFixedWidth } = object;
  const x = clamp(box.x, 0, Math.max(0, page.width - size));
  const room = page.width - x;
  const lines = wrapText(text, size, hasFixedWidth ? Math.min(box.width, room) : room, measure);
  const widest = Math.max(...(text.trim() ? lines : [placeholder]).map((line) => measure(line, size)));
  const height = lines.length * TEXT_LINE.height * size;
  return {
    ...object,
    lines,
    box: {
      x,
      y: clamp(box.y, 0, Math.max(0, page.height - height)),
      width: Math.min(room, hasFixedWidth ? box.width : Math.max(widest, size)),
      height,
    },
  };
}

/** Null if a browser would not open it. */
export function webUrl(address: string): string | null {
  const typed = address.trim();
  const hasScheme = /^https?:\/\//i.test(typed);
  if (/[\s\p{Cc}]/u.test(typed) || (!hasScheme && /^[a-z][a-z\d+.-]*:(?!\d)/i.test(typed))) return null;
  const url = hasScheme ? typed : `https://${typed}`;
  try {
    const { hostname, username } = new URL(url);
    return username === "" && (hasScheme ? hostname !== "" : /^[^.].*\.[^.]{2,}$/.test(hostname)) ? url : null;
  } catch {
    return null;
  }
}

export const mailUrl = (address: string): string | null =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim()) ? `mailto:${address.trim()}` : null;

export function targetOf({ opens, address, page }: Pick<LinkObject, "opens" | "address" | "page">): LinkTarget | null {
  if (opens === "page") return { kind: "page", pageIndex: page - 1 };
  const url = opens === "web" ? webUrl(address) : opens === "mail" ? mailUrl(address) : null;
  return url === null ? null : { kind: "url", url };
}

export function linkObject(link: ReportedLink): LinkObject {
  const { id, pageIndex, x, y, width, height, target } = link;
  const isMail = target?.kind === "url" && /^mailto:/i.test(target.url);
  return {
    id: `link-${id}`, pageIndex, box: { x, y, width, height }, kind: "link", source: link,
    opens: target === null ? null : target.kind === "page" ? "page" : isMail ? "mail" : "web",
    address: target?.kind === "url" ? target.url.replace(/^mailto:/i, "") : "",
    page: target?.kind === "page" ? target.pageIndex + 1 : 1,
  };
}

/** What differs from the file, or null for a link that stays as it is. */
function changeOf(object: LinkObject & { source: ReportedLink }): ChangedLink | null {
  const { source, box } = object;
  const original = linkObject(source);
  const isMoved = (["x", "y", "width", "height"] as const).some((side) => box[side] !== source[side]);
  const isRetargeted = object.opens !== original.opens || object.address !== original.address || object.page !== original.page;
  if (!isMoved && !isRetargeted) return null;
  const target = isRetargeted ? targetOf(object) : null;
  return { id: source.id, ...(isMoved ? { box } : {}), ...(target ? { target } : {}) };
}

/** True if the link can be written, or opens what it did before. */
export const isLinkComplete = (object: LinkObject): boolean =>
  targetOf(object) !== null || (object.source !== null && !changeOf({ ...object, source: object.source, box: object.source }));

/** What the operation has to do so that the file looks like the screen. */
export function editsOf(objects: readonly Placed[], existing: readonly ReportedLink[]): Omit<EditInput, "file" | "outputName"> {
  const pictures = [...new Set(objects.flatMap((object) => (object.kind === "image" ? [object.picture] : [])))];
  const images = pictures.map((picture, index): InputFile => toInputFile(picture, `image-${index}`));
  const marks: EditMark[] = [];
  const added: NewLink[] = [];
  const changed: ChangedLink[] = [];
  for (const object of objects) {
    const { pageIndex, box } = object;
    switch (object.kind) {
      case "text": {
        const { lines, size, align, color, cover } = object;
        marks.push({
          kind: "text", pageIndex, ...box, lines, size, align, color: rgbFromHex(color),
          ...(cover ? { cover: { ...cover, color: rgbFromHex(cover.color) } } : {}),
        });
        break;
      }
      case "image":
        marks.push({ kind: "image", pageIndex, ...box, image: pictures.indexOf(object.picture) });
        break;
      case "cover":
        marks.push({ kind: "rectangle", pageIndex, ...box, line: null, fill: rgbFromHex(object.color), thickness: 1, opacity: 1 });
        break;
      case "rectangle":
      case "ellipse": {
        const { kind, line, fill, thickness, opacity } = object;
        marks.push({ kind, pageIndex, ...box, thickness, opacity, line: line === null ? null : rgbFromHex(line), fill: fill === null ? null : rgbFromHex(fill) });
        break;
      }
      case "line":
      case "arrow": {
        const [from, to] = endsOf(object);
        const { color, thickness, opacity } = object;
        marks.push({ kind: "line", pageIndex, from, to, hasArrow: object.kind === "arrow", color: rgbFromHex(color), thickness, opacity });
        break;
      }
      case "link": {
        const { source } = object;
        const change = source && changeOf({ ...object, source });
        const target = source ? null : targetOf(object);
        if (change) changed.push(change);
        if (target) added.push({ pageIndex, ...box, target });
      }
    }
  }
  const kept = new Set(objects.flatMap((object) => (object.kind === "link" && object.source ? [object.source.id] : [])));
  return { images, marks, links: { added, changed, removed: existing.map(({ id }) => id).filter((id) => !kept.has(id)) } };
}

export const hasEdits = ({ marks, links }: Pick<EditInput, "marks" | "links">): boolean =>
  marks.length + links.added.length + links.changed.length + links.removed.length > 0;
