import { isSafeLink } from "../../pdf/bookmarkTree";
import { isRgbColor, type RgbColor } from "../../pdf/color";
import type { LinkTarget } from "../../pdf/links";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type EditMessages = typeof import("./messages.vi").default;
export const message = messagesOf<EditMessages>();

/** In points from the top left corner of the page as displayed. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

export type TextAlign = "left" | "center" | "right";

export type EditMark = { /** Zero-based. */ readonly pageIndex: number } & (
  | (Box & {
      readonly kind: "text";
      /** As broken on screen, so that the file looks the same. */
      readonly lines: readonly string[];
      readonly size: number;
      readonly color: RgbColor;
      readonly align: TextAlign;
      /** Paints over the text that this one replaces, below everything else that is added. */
      readonly cover?: Box & { readonly color: RgbColor };
    })
  /** A picture, by its position in `images`. */
  | (Box & { readonly kind: "image"; readonly image: number })
  | (Box & {
      readonly kind: "rectangle" | "ellipse";
      readonly line: RgbColor | null;
      readonly fill: RgbColor | null;
      readonly thickness: number;
      readonly opacity: number;
    })
  | {
      readonly kind: "line";
      readonly from: Point;
      readonly to: Point;
      readonly hasArrow: boolean;
      readonly color: RgbColor;
      readonly thickness: number;
      readonly opacity: number;
    }
);

export interface NewLink extends Box {
  readonly pageIndex: number;
  readonly target: LinkTarget;
}

export interface ChangedLink {
  /** As reported by `read-links`. */
  readonly id: string;
  /** Left out when the place stays the same. */
  readonly box?: Box;
  /** Left out when the target stays the same. */
  readonly target?: LinkTarget;
}

/** Puts content on pages and changes links. What the pages show already stays in the file. */
export interface EditInput {
  readonly file: InputFile;
  /** JPG or PNG. Stored once, however many marks use it. */
  readonly images: readonly InputFile[];
  /** From back to front. */
  readonly marks: readonly EditMark[];
  readonly links: {
    readonly added: readonly NewLink[];
    readonly changed: readonly ChangedLink[];
    readonly removed: readonly string[];
  };
  readonly outputName: string;
}

const MAX_MARKS = 5000;

const isPoint = ({ x, y }: Point) => Number.isFinite(x) && Number.isFinite(y);
const isBox = (box: Box) => isPoint(box) && Number.isFinite(box.width) && Number.isFinite(box.height) && box.width > 0 && box.height > 0;
const isStroke = ({ thickness, opacity }: { thickness: number; opacity: number }) =>
  thickness > 0 && Number.isFinite(thickness) && opacity > 0 && opacity <= 1;

function isMark(mark: EditMark, images: readonly InputFile[]): boolean {
  switch (mark.kind) {
    case "text":
      return isBox(mark) && mark.size > 0 && Number.isFinite(mark.size) && isRgbColor(mark.color) &&
        mark.lines.some((line) => line.trim()) && (!mark.cover || (isBox(mark.cover) && isRgbColor(mark.cover.color)));
    case "image":
      return isBox(mark) && images[mark.image] !== undefined;
    case "line":
      return isPoint(mark.from) && isPoint(mark.to) && isStroke(mark) && isRgbColor(mark.color);
    default:
      return isBox(mark) && isStroke(mark) && (mark.line !== null || mark.fill !== null) &&
        [mark.line, mark.fill].every((color) => color === null || isRgbColor(color));
  }
}

const isTarget = (target: LinkTarget) =>
  target.kind === "url" ? isSafeLink(target.url) : Number.isInteger(target.pageIndex) && target.pageIndex >= 0;

export const editOperation = operationRef<EditInput>("edit", ({ images, marks, links }) => {
  const count = marks.length + links.added.length + links.changed.length + links.removed.length;
  if (count === 0) throw invalidInput(message("edit.error.nothing"));
  if (marks.length + links.added.length > MAX_MARKS) throw invalidInput(message("edit.error.too-many", { max: MAX_MARKS }));
  if (!marks.every((mark) => isMark(mark, images))) throw invalidInput(message("edit.error.mark"));
  const isLinkFine = links.added.every((link) => isBox(link) && isTarget(link.target)) &&
    links.changed.every(({ box, target }) => (!box || isBox(box)) && (!target || isTarget(target)));
  if (!isLinkFine) throw invalidInput(message("edit.error.link"));
});

export interface ReportedLink extends Box {
  readonly id: string;
  readonly pageIndex: number;
  /** Null for a link that opens another file, runs a script or leads nowhere. */
  readonly target: LinkTarget | null;
}

/** Content of the JSON file that `read-links` returns. */
export interface LinkReport {
  readonly isSigned: boolean;
  readonly links: readonly ReportedLink[];
}

export const readLinksOperation = operationRef<{ readonly file: InputFile }>("read-links", () => {});
