import { PDFArray, PDFDict, type PDFDocument, PDFName, PDFNumber, type PDFObject, PDFRef, PDFStream } from "@cantoo/pdf-lib";

import { decodeText } from "./bookmarks";
import { visitOperators } from "./contentStream";
import { FIELD_FLAGS, formOf, type FormField, type FormWidget, inherited } from "./formFields";
import { resolve } from "./pageResources";
import { embedTextFont, type TextFont } from "./textFont";

const name = (value: string) => PDFName.of(value);
const num = (value: number) => String(Number(value.toFixed(3)));

/** Height of capitals with accents, and depth of letters below the line, as shares of the size. */
const [ASCENT, DESCENT] = [1.0, 0.25];
const LINE_HEIGHT = ASCENT + DESCENT;
const AUTO_SIZE = { min: 4, max: 12 };
const HIGHLIGHT = "0.6 0.757 0.855 rg";

/** Embeds the font of the app on first use, so that files without new text do not grow. */
export class FieldFont {
  private font: Promise<TextFont> | undefined;
  constructor(private readonly document: PDFDocument) {}
  get(): Promise<TextFont> {
    return (this.font ??= embedTextFont(this.document));
  }
}

function numbersOf(document: PDFDocument, value: PDFObject | undefined): number[] {
  const list = resolve(document.context, value);
  const items = list instanceof PDFArray ? list.asArray().map((item) => resolve(document.context, item)) : [];
  return items.every((item) => item instanceof PDFNumber) ? items.map((item) => (item as PDFNumber).asNumber()) : [];
}

const colorOperator = (color: readonly number[], isStroke: boolean) => {
  const operator = { 1: "g", 3: "rg", 4: "k" }[color.length];
  return operator && `${color.map(num).join(" ")} ${isStroke ? operator.toUpperCase() : operator}`;
};

/** Size and color of the text. The font itself is replaced, because it rarely has Vietnamese letters. */
function textStyle(document: PDFDocument, field: PDFDict): { size: number; color: string } {
  const text = decodeText(inherited(document, field, "DA") ?? resolve(document.context, formOf(document)?.get(name("DA")))) ?? "";
  let [size, color] = [0, "0 g"];
  try {
    visitOperators(new TextEncoder().encode(text), (operator, operands) => {
      const values = operands.flatMap((operand) => (operand.kind === "number" ? [operand.value] : []));
      if (operator === "Tf") size = Math.abs(values.at(-1) ?? 0);
      else if ((operator === "g" && values.length === 1) || (operator === "rg" && values.length === 3) || (operator === "k" && values.length === 4)) {
        color = colorOperator(values, false) ?? color;
      }
    });
  } catch {
    // An unreadable style falls back to black text that fits.
  }
  return { size, color };
}

interface Frame {
  readonly width: number;
  readonly height: number;
  readonly border: number;
  readonly matrix: readonly number[];
  /** Background and border. */
  readonly decoration: string;
}

function frameOf(document: PDFDocument, widget: PDFDict, isRound = false): Frame | undefined {
  const { context } = document;
  const [x1, y1, x2, y2] = numbersOf(document, widget.get(name("Rect")));
  const [w, h] = [Math.abs(x2 - x1), Math.abs(y2 - y1)];
  if (!(w > 0 && h > 0)) return undefined;
  const look = resolve(context, widget.get(name("MK")));
  const style = resolve(context, widget.get(name("BS")));
  const entry = (key: string) => (look instanceof PDFDict ? look.get(name(key)) : undefined);
  const turned = resolve(context, entry("R"));
  const angle = turned instanceof PDFNumber ? ((turned.asNumber() % 360) + 360) % 360 : 0;
  const [width, height] = angle % 180 === 0 ? [w, h] : [h, w];
  const matrix = { 90: [0, 1, -1, 0, w, 0], 180: [-1, 0, 0, -1, w, h], 270: [0, -1, 1, 0, 0, h] }[angle] ?? [1, 0, 0, 1, 0, 0];
  const line = colorOperator(numbersOf(document, entry("BC")), true);
  const fill = colorOperator(numbersOf(document, entry("BG")), false);
  const stated = style instanceof PDFDict ? resolve(context, style.get(name("W"))) : numbersOf(document, widget.get(name("Border")))[2];
  const thickness = stated instanceof PDFNumber ? stated.asNumber() : typeof stated === "number" ? stated : 1;
  const border = line ? Math.max(0, thickness) : 0;
  const shape = (inset: number) =>
    isRound
      ? circle(width / 2, height / 2, Math.min(width, height) / 2 - inset)
      : `${num(inset)} ${num(inset)} ${num(width - 2 * inset)} ${num(height - 2 * inset)} re`;
  const decoration = [
    fill ? `q ${fill} ${shape(0)} f Q` : "",
    line && border > 0 ? `q ${line} ${num(border)} w ${shape(border / 2)} S Q` : "",
  ].filter(Boolean).join("\n");
  return { width, height, border, matrix, decoration };
}

function circle(x: number, y: number, radius: number): string {
  const k = radius * 0.5523;
  const point = (dx: number, dy: number) => `${num(x + dx)} ${num(y + dy)}`;
  return [
    `${point(radius, 0)} m`,
    `${point(radius, k)} ${point(k, radius)} ${point(0, radius)} c`,
    `${point(-k, radius)} ${point(-radius, k)} ${point(-radius, 0)} c`,
    `${point(-radius, -k)} ${point(-k, -radius)} ${point(0, -radius)} c`,
    `${point(k, -radius)} ${point(radius, -k)} ${point(radius, 0)} c h`,
  ].join(" ");
}

function addStream(document: PDFDocument, { width, height, matrix }: Frame, content: string, font?: TextFont): PDFRef {
  const { context } = document;
  return context.register(context.flateStream(content, {
    Type: "XObject", Subtype: "Form", BBox: [0, 0, width, height], Matrix: [...matrix],
    Resources: font ? { Font: { Text: font.font.ref } } : {},
  }));
}

const cleanLine = (text: string) => text.normalize("NFC").replace(/\t/g, "    ").replace(/\p{Cc}/gu, "");
export const linesOf = (text: string): string[] => text.split(/\r\n|\r|\n|\u2028|\u2029/).map(cleanLine);

/** Breaks at spaces, and inside words that are longer than a line. */
function wrap(font: TextFont, text: string, size: number, width: number): string[] {
  return linesOf(text).flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.split(/(?<= )/)) {
      if (font.widthOfText((line + word).trimEnd(), size) <= width) {
        line += word;
        continue;
      }
      if (line) lines.push(line.trimEnd());
      line = "";
      for (const character of word) {
        if (line && font.widthOfText(line + character, size) > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line.trimEnd());
    return lines;
  });
}

const showText = (font: TextFont, text: string, x: number, y: number) =>
  text ? `1 0 0 1 ${num(x)} ${num(y)} Tm ${font.font.encodeText(text).toString()} Tj` : "";

/**
 * Draws the text of a text field or dropdown list, or the lines of a list. The
 * size that the form states is a maximum: text that is cut off would be lost in print.
 */
async function drawText(document: PDFDocument, field: FormField, widget: FormWidget, text: string, selected: readonly string[], fonts: FieldFont) {
  const frame = frameOf(document, widget.dict);
  if (!frame) return;
  const { width, height, border } = frame;
  const has = (flag: number) => (field.flags & flag) !== 0;
  const isList = field.kind === "list";
  const isMultiline = field.kind === "text" && has(FIELD_FLAGS.multiline);
  const cells = field.kind === "text" && has(FIELD_FLAGS.comb) && !isMultiline ? field.maxLength : undefined;
  const { size: stated, color } = textStyle(document, widget.dict);
  const padding = Math.min(Math.max(2, 2 * border), width / 4);
  const room = width - 2 * padding;
  const tall = height - 2 * border;
  const parts: string[] = [];
  let font: TextFont | undefined;

  if (isList ? field.options.length > 0 : text !== "") {
    font = await fonts.get();
    const used = font;
    const alignment = inherited(document, widget.dict, "Q") ?? resolve(document.context, formOf(document)?.get(name("Q")));
    const share = alignment instanceof PDFNumber ? ({ 1: 0.5, 2: 1 }[alignment.asNumber()] ?? 0) : 0;
    const startOf = (line: string, size: number) => padding + share * (room - used.widthOfText(line, size));
    if (isList) {
      const size = stated || AUTO_SIZE.max;
      const step = size * LINE_HEIGHT;
      const first = resolve(document.context, field.dicts[0].get(name("TI")));
      const top = first instanceof PDFNumber ? Math.max(0, first.asNumber()) : 0;
      const visible = field.options.slice(top, top + Math.ceil(tall / step));
      visible.forEach(({ value }, row) => {
        if (selected.includes(value)) parts.push(`q ${HIGHLIGHT} ${num(border)} ${num(height - border - (row + 1) * step)} ${num(width - 2 * border)} ${num(step)} re f Q`);
      });
      const lines = visible.map(({ label }, row) => showText(used, cleanLine(label), padding, height - border - row * step - ASCENT * size));
      parts.push(`BT ${color} /Text ${num(size)} Tf ${lines.join(" ")} ET`);
    } else if (isMultiline) {
      let size = stated || AUTO_SIZE.max;
      let lines = wrap(font, text, size, room);
      while (size > AUTO_SIZE.min && lines.length * size * LINE_HEIGHT > tall - 2) {
        size = Math.max(AUTO_SIZE.min, size - Math.max(0.5, size * 0.05));
        lines = wrap(font, text, size, room);
      }
      const shown = lines.map((line, row) => showText(used, line, startOf(line, size), height - border - 1 - row * size * LINE_HEIGHT - ASCENT * size));
      parts.push(`BT ${color} /Text ${num(size)} Tf ${shown.join(" ")} ET`);
    } else {
      const line = linesOf(text).join(" ");
      const widest = cells ? width / cells : room;
      const natural = cells ? Math.max(...[...line].map((character) => used.widthOfText(character, 1))) : font.widthOfText(line, 1);
      // Many forms state a size that only fits their box without the space above and below.
      const tallest = stated && stated <= tall ? stated : Math.min(tall / LINE_HEIGHT, cells ? Infinity : Math.max(AUTO_SIZE.max, tall * 0.6));
      const size = Math.min(tallest, Math.max(AUTO_SIZE.min, widest / (natural || 1)));
      const y = (height - LINE_HEIGHT * size) / 2 + DESCENT * size;
      const characters = [...line];
      const offset = cells ? Math.round(share * Math.max(0, cells - characters.length)) : 0;
      const shown = cells
        ? characters.map((character, index) => showText(used, character, (index + offset + 0.5) * widest - used.widthOfText(character, size) / 2, y)).join(" ")
        : showText(font, line, startOf(line, size), y);
      parts.push(`BT ${color} /Text ${num(size)} Tf ${shown} ET`);
    }
  }
  const clip = `${num(border)} ${num(border)} ${num(width - 2 * border)} ${num(height - 2 * border)} re W n`;
  const content = `${frame.decoration}\n/Tx BMC\nq ${clip}\n${parts.join("\n")}\nQ\nEMC\n`;
  widget.dict.set(name("AP"), document.context.obj({ N: addStream(document, frame, content, font) }));
}

/** Draws the ticked and the empty state of a box that has no drawings. */
export function drawBox(document: PDFDocument, kind: "checkbox" | "radio", widget: PDFDict, onState: string): void {
  const frame = frameOf(document, widget, kind === "radio");
  if (!frame) return;
  const { color } = textStyle(document, widget);
  const { width, height, decoration } = frame;
  const side = Math.min(width, height);
  const at = (x: number, y: number) => `${num((width - side) / 2 + x * side)} ${num((height - side) / 2 + y * side)}`;
  const mark = kind === "radio"
    ? `q ${color} ${circle(width / 2, height / 2, side / 4)} f Q`
    : `q ${color.replace(/(g|rg|k)$/, (operator) => operator.toUpperCase())} ${num(side * 0.12)} w 1 J 1 j ${at(0.22, 0.5)} m ${at(0.42, 0.28)} l ${at(0.78, 0.74)} l S Q`;
  const states = document.context.obj({});
  states.set(name(onState), addStream(document, frame, `${decoration}\n${mark}\n`));
  states.set(name("Off"), addStream(document, frame, `${decoration}\n`));
  widget.set(name("AP"), document.context.obj({ N: states }));
}

export function hasStateDrawing({ context }: PDFDocument, widget: PDFDict, state: string): boolean {
  const states = resolve(context, widget.get(name("AP")));
  const normal = states instanceof PDFDict ? resolve(context, states.get(name("N"))) : undefined;
  return normal instanceof PDFDict && resolve(context, normal.get(name(state))) instanceof PDFStream;
}

/** Draws the value of a text field, dropdown list or list as every viewer will show it. */
export async function drawValue(document: PDFDocument, field: FormField, value: string | readonly string[], fonts: FieldFont): Promise<void> {
  const selected = typeof value === "string" ? [value] : value;
  const isHidden = (field.flags & FIELD_FLAGS.password) !== 0 && field.kind === "text";
  const text = isHidden || field.kind === "list" ? "" : field.kind === "dropdown"
    ? (field.options.find((option) => option.value === value)?.label ?? selected[0] ?? "")
    : (selected[0] ?? "");
  for (const widget of field.widgets) await drawText(document, field, widget, text, selected, fonts);
}
