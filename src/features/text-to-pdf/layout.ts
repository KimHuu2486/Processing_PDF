/** Sets styled text on pages: wrapping, page breaks, tables, links and bookmarks. */
import {
  type Color,
  degrees,
  drawLinesOfText,
  PDFDocument,
  type PDFFont,
  type PDFName,
  type PDFPage,
  PDFString,
  rgb,
  StandardFonts,
  TextRenderingMode,
} from "@cantoo/pdf-lib";

import { type OutlineEntry, setOutline } from "../../pdf/outline";
import { embedTextFont, preloadTextFont } from "../../pdf/textFont";
import type { OperationContext } from "../../platform/job";
import type { Message } from "../../platform/messages";
import { DEFAULT_FONT_SIZE, message, PAGE_SIZES, type TextToPdfInput } from "./operation";

preloadTextFont();

export interface TextStyle {
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly code?: boolean;
  readonly strike?: boolean;
  /** An absolute address. */
  readonly link?: string;
}

/** Text of one style. Spaces are kept as they are; "\n" ends the line. */
export interface Run {
  readonly text: string;
  readonly style: TextStyle;
}

interface Segment extends Run {
  readonly x: number;
  readonly width: number;
}

interface Line {
  readonly segments: readonly Segment[];
  readonly width: number;
}

export type Align = "left" | "center" | "right";

export interface Table {
  readonly header: readonly (readonly Run[])[];
  readonly rows: readonly (readonly (readonly Run[])[])[];
  readonly align: readonly Align[];
}

const MARGIN = 56;
const LINE_HEIGHT = 1.45;
const CELL_PADDING = 5;
const INK = rgb(0.1, 0.1, 0.1);
const LINK = rgb(0.05, 0.3, 0.7);
const RULE = rgb(0.75, 0.75, 0.75);
const SHADE = rgb(0.95, 0.95, 0.95);
const MAX_LISTED_CHARACTERS = 20;

export class Layout {
  readonly fontSize: number;
  private page!: PDFPage;
  /** Distance of the next line's top from the page's bottom. */
  private y = 0;
  private left = MARGIN;
  /** x positions of the bars beside open quotes. */
  private readonly quotes: number[] = [];
  private readonly outline: OutlineEntry[] = [];
  private readonly missing = new Set<string>();
  private readonly widths = new Map<PDFFont, Map<string, number>>();
  private readonly characters: Map<PDFFont, Set<number>>;
  private fontKeys = new Map<PDFFont, PDFName>();
  private pageCount = 0;

  private constructor(
    readonly document: PDFDocument,
    private readonly textFont: PDFFont,
    private readonly codeFont: PDFFont,
    private readonly pageSize: readonly [number, number],
    fontSize: number,
    private readonly context: OperationContext,
  ) {
    this.fontSize = fontSize;
    this.characters = new Map([textFont, codeFont].map((font) => [font, new Set(font.getCharacterSet())]));
    this.newPage();
  }

  static async create(
    { pageSize = "a4", fontSize = DEFAULT_FONT_SIZE }: TextToPdfInput,
    context: OperationContext,
  ): Promise<Layout> {
    const document = await PDFDocument.create();
    const { font } = await embedTextFont(document);
    const codeFont = await document.embedFont(StandardFonts.Courier);
    return new Layout(document, font, codeFont, PAGE_SIZES[pageSize], fontSize, context);
  }

  private get right(): number {
    return this.pageSize[0] - MARGIN;
  }

  private get top(): number {
    return this.pageSize[1] - MARGIN;
  }

  newPage(): void {
    this.page = this.document.addPage([...this.pageSize]);
    this.fontKeys = new Map();
    this.y = this.top;
    this.pageCount += 1;
    this.context.progress({
      phase: "processing",
      fraction: null,
      message: message("text-to-pdf.progress", { page: this.pageCount }),
    });
  }

  /** Starts a new page unless this much height is left. */
  private ensure(height: number): void {
    if (this.y - height < MARGIN && this.y < this.top) this.newPage();
  }

  /** Space between blocks; none at the top of a page. */
  gap(height: number): void {
    if (this.y >= this.top) return;
    this.drawQuoteBars(height);
    this.y -= height;
  }

  indented(width: number, draw: () => void): void {
    // Deep nesting must leave room for text.
    const step = this.right - this.left - width > 120 ? width : 0;
    this.left += step;
    draw();
    this.left -= step;
  }

  quote(draw: () => void): void {
    this.quotes.push(this.left + 3);
    this.indented(14, draw);
    this.quotes.pop();
  }

  heading(runs: readonly Run[], level: number): void {
    const size = this.fontSize * [2, 1.6, 1.3, 1.15, 1, 1][level - 1];
    const lines = this.wrap(runs.map(({ text, style }) => ({ text, style: { ...style, bold: true } })), size, this.right - this.left);
    this.gap(size * 0.6);
    // A heading stays with the first lines of what follows.
    this.ensure(lines.length * size * LINE_HEIGHT + 3 * this.fontSize * LINE_HEIGHT);
    const title = runs.map(({ text }) => text).join("").replace(/\s+/g, " ").trim();
    if (title) this.outline.push({ title, level, page: this.page.ref, top: this.y });
    this.lines(lines, size);
  }

  paragraph(runs: readonly Run[]): void {
    this.lines(this.wrap(runs, this.fontSize, this.right - this.left), this.fontSize);
  }

  /** Text beside a marker such as a bullet. */
  listItem(marker: string, draw: () => void): void {
    const run = { text: marker, style: {} };
    const width = this.measure(marker, {}, this.fontSize) + 6;
    this.ensure(this.fontSize * LINE_HEIGHT);
    this.drawLine({ segments: [{ ...run, x: 0, width }], width }, this.left, this.y, this.fontSize);
    this.indented(Math.max(16, width), draw);
  }

  code(text: string): void {
    const size = this.fontSize * 0.9;
    const runs = [{ text, style: { code: true } }];
    const lines = this.wrap(runs, size, this.right - this.left - 2 * CELL_PADDING);
    for (const line of lines) {
      const height = size * LINE_HEIGHT;
      this.ensure(height);
      this.page.drawRectangle({ x: this.left, y: this.y - height, width: this.right - this.left, height, color: SHADE });
      this.drawQuoteBars(height);
      this.drawLine(line, this.left + CELL_PADDING, this.y, size);
      this.y -= height;
    }
  }

  rule(): void {
    this.ensure(this.fontSize);
    this.page.drawLine({
      start: { x: this.left, y: this.y - this.fontSize / 2 },
      end: { x: this.right, y: this.y - this.fontSize / 2 },
      thickness: 0.75,
      color: RULE,
    });
    this.y -= this.fontSize;
  }

  table({ header, rows, align }: Table): void {
    const size = this.fontSize * 0.92;
    const height = size * LINE_HEIGHT;
    const bold = header.map((cell) => cell.map(({ text, style }) => ({ text, style: { ...style, bold: true } })));
    const widths = this.columnWidths([bold, ...rows], size);
    const wrapRow = (cells: readonly (readonly Run[])[]) =>
      widths.map((width, column) => this.wrap(cells[column] ?? [], size, width - 2 * CELL_PADDING));
    const rowHeight = (lineCount: number) => lineCount * height + 2 * CELL_PADDING;
    const lineCount = (cells: readonly (readonly Line[])[]) => Math.max(1, ...cells.map((lines) => lines.length));

    const draw = (cells: readonly (readonly Line[])[], from: number, count: number, shaded: boolean) => {
      let x = this.left;
      const bottom = this.y - rowHeight(count);
      widths.forEach((width, column) => {
        this.page.drawRectangle({
          x, y: bottom, width, height: rowHeight(count),
          borderColor: RULE, borderWidth: 0.5, ...(shaded && { color: SHADE }),
        });
        cells[column].slice(from, from + count).forEach((line, index) => {
          const free = width - 2 * CELL_PADDING - line.width;
          const shift = align[column] === "right" ? free : align[column] === "center" ? free / 2 : 0;
          this.drawLine(line, x + CELL_PADDING + Math.max(0, shift), this.y - CELL_PADDING - index * height, size);
        });
        x += width;
      });
      this.drawQuoteBars(rowHeight(count));
      this.y = bottom;
    };

    const head = wrapRow(bold);
    const headCount = lineCount(head);
    const pageLines = Math.floor((this.top - MARGIN - 2 * CELL_PADDING) / height);
    const repeatsHeader = headCount <= pageLines / 3;
    const place = (cells: readonly (readonly Line[])[], isHeader: boolean) => {
      const total = lineCount(cells);
      for (let from = 0; from < total; ) {
        // A row moves to the next page whole if it fits there; the header takes a row with it.
        const wanted = Math.min(total - from, pageLines - (isHeader ? 0 : headCount)) + (isHeader ? 1 : 0);
        if (this.y < this.top && this.y - rowHeight(wanted) - (isHeader ? 2 * CELL_PADDING : 0) < MARGIN) {
          this.newPage();
          if (!isHeader && repeatsHeader) draw(head, 0, headCount, true);
        }
        const fitting = Math.max(1, Math.floor((this.y - MARGIN - 2 * CELL_PADDING) / height));
        const count = Math.min(total - from, fitting);
        draw(cells, from, count, isHeader);
        from += count;
      }
    };
    place(head, true);
    for (const row of rows) place(wrapRow(row), false);
  }

  /** Natural widths if they fit; otherwise long columns give way first. */
  private columnWidths(rows: readonly (readonly (readonly Run[])[])[], size: number): number[] {
    const available = this.right - this.left;
    const columns = rows[0].length;
    const natural = new Array<number>(columns).fill(0);
    const least = new Array<number>(columns).fill(0);
    for (const row of rows) {
      for (let column = 0; column < columns; column += 1) {
        const lines = this.wrap(row[column] ?? [], size, Infinity);
        const words = (row[column] ?? []).flatMap(({ text, style }) =>
          text.split(/\s+/).map((word) => this.measure(word, style, size)));
        natural[column] = Math.max(natural[column], ...lines.map(({ width }) => width));
        least[column] = Math.max(least[column], ...words);
      }
    }
    // A hair more than measured, so that rounding does not wrap a line that fits.
    const padding = 2 * CELL_PADDING + 0.1;
    const wide = natural.map((width) => width + padding);
    const narrow = least.map((width) => Math.min(width, available / columns) + padding);
    const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
    if (sum(wide) <= available) return wide;
    const spare = available - sum(narrow);
    if (spare <= 0) return narrow.map((width) => (width / sum(narrow)) * available);
    const demand = wide.map((width, column) => Math.max(0, width - narrow[column]));
    return narrow.map((width, column) => width + (demand[column] / sum(demand)) * spare);
  }

  private fontFor({ code }: TextStyle, text: string): PDFFont {
    // The code font has no Vietnamese letters.
    const known = this.characters.get(this.codeFont)!;
    return code && [...text].every((character) => known.has(character.codePointAt(0)!)) ? this.codeFont : this.textFont;
  }

  private measure(text: string, style: TextStyle, size: number): number {
    const font = this.fontFor(style, text);
    let known = this.widths.get(font);
    if (!known) this.widths.set(font, (known = new Map()));
    let width = known.get(text);
    if (width === undefined) {
      width = font.widthOfTextAtSize(text, 1);
      if (text.length <= 24) known.set(text, width);
    }
    return width * size;
  }

  wrap(runs: readonly Run[], size: number, maxWidth: number): Line[] {
    const lines: Line[] = [];
    let line: Run[] = [];
    let spaces: Run[] = [];
    let word: Run[] = [];
    let lineWidth = 0;
    const widthOf = (parts: readonly Run[]) =>
      parts.reduce((sum, { text, style }) => sum + this.measure(text, style, size), 0);
    const endLine = () => {
      lines.push(this.toLine(line, size));
      line = [];
      spaces = [];
      lineWidth = 0;
    };
    const endWord = () => {
      if (word.length === 0) return;
      let parts = word;
      word = [];
      let width = widthOf(parts);
      const lead = widthOf(spaces);
      if (lineWidth > 0 && lineWidth + lead + width > maxWidth) endLine();
      else {
        line.push(...spaces);
        lineWidth += lead;
      }
      spaces = [];
      while (lineWidth + width > maxWidth) {
        const [start, rest] = this.split(parts, size, maxWidth - lineWidth, lineWidth === 0);
        line.push(...start);
        if (rest.length === 0) {
          lineWidth += widthOf(start);
          return;
        }
        endLine();
        parts = rest;
        width = widthOf(parts);
      }
      line.push(...parts);
      lineWidth += width;
    };
    for (const { text, style } of runs) {
      for (const part of text.split(/(\n| +)/)) {
        if (!part) continue;
        if (part === "\n") {
          endWord();
          endLine();
        } else if (part[0] === " ") {
          endWord();
          spaces.push({ text: part, style });
        } else word.push({ text: part, style });
      }
    }
    endWord();
    if (line.length > 0 || lines.length === 0) endLine();
    return lines;
  }

  /** Cuts a word that is wider than a line. Takes one character at least if `force`. */
  private split(parts: readonly Run[], size: number, space: number, force: boolean): [Run[], Run[]] {
    const start: Run[] = [];
    let used = 0;
    let taken = 0;
    for (const [index, { text, style }] of parts.entries()) {
      // One font for the whole piece, as it is drawn.
      const font = this.fontFor(style, text);
      let cut = 0;
      for (const character of text) {
        const width = this.measure(character, font === this.codeFont ? style : { ...style, code: false }, size);
        if (used + width > space && (taken > 0 || !force)) {
          if (cut > 0) start.push({ text: text.slice(0, cut), style });
          return [start, [{ text: text.slice(cut), style }, ...parts.slice(index + 1)]];
        }
        used += width;
        taken += 1;
        cut += character.length;
      }
      start.push({ text, style });
    }
    return [start, []];
  }

  /** Joins neighbours of one style, so that text can be selected and found as a whole. */
  private toLine(runs: readonly Run[], size: number): Line {
    const joined: Run[] = [];
    for (const run of runs) {
      const last = joined.at(-1);
      if (last?.style === run.style) joined[joined.length - 1] = { text: last.text + run.text, style: run.style };
      else joined.push(run);
    }
    let x = 0;
    const segments = joined.map((run) => {
      const width = this.measure(run.text, run.style, size);
      const segment = { ...run, x, width };
      x += width;
      return segment;
    });
    return { segments, width: x };
  }

  private lines(lines: readonly Line[], size: number): void {
    const height = size * LINE_HEIGHT;
    for (const line of lines) {
      this.ensure(height);
      this.drawQuoteBars(height);
      this.drawLine(line, this.left, this.y, size);
      this.y -= height;
    }
  }

  private drawQuoteBars(height: number): void {
    const bottom = Math.max(MARGIN, this.y - height);
    for (const x of this.quotes) {
      this.page.drawRectangle({ x, y: bottom, width: 2, height: this.y - bottom, color: RULE });
    }
  }

  private drawLine({ segments }: Line, left: number, top: number, size: number): void {
    const baseline = top - size * (LINE_HEIGHT / 2 + 0.35);
    for (const { text, style, x, width } of segments) {
      const color = style.link ? LINK : INK;
      if (text.trim()) this.drawText(text, style, left + x, baseline, size, color);
      const line = (y: number) =>
        this.page.drawLine({
          start: { x: left + x, y }, end: { x: left + x + width, y }, thickness: size * 0.05, color,
        });
      if (style.strike) line(baseline + size * 0.28);
      if (style.link) {
        line(baseline - size * 0.12);
        this.addLink(style.link, [left + x, baseline - size * 0.3, left + x + width, baseline + size]);
      }
    }
  }

  private drawText(text: string, style: TextStyle, x: number, y: number, size: number, color: Color): void {
    const font = this.fontFor(style, text);
    const known = this.characters.get(font)!;
    for (const character of text) {
      if (!known.has(character.codePointAt(0)!)) this.missing.add(character);
    }
    let key = this.fontKeys.get(font);
    if (!key) {
      key = this.page.node.newFontDictionary(font.name, font.ref);
      this.fontKeys.set(font, key);
    }
    this.page.pushOperators(
      ...drawLinesOfText([font.encodeText(text)], {
        font: key, size, x, y, color,
        rotate: degrees(0),
        xSkew: degrees(0),
        // The library names the axes the other way round: this slants to the right.
        ySkew: degrees(style.italic ? 12 : 0),
        lineHeight: size,
        // The font comes in one weight.
        ...(style.bold && {
          renderMode: TextRenderingMode.FillAndOutline, strokeColor: color, strokeWidth: size * 0.035,
        }),
      }),
    );
  }

  private addLink(address: string, rect: number[]): void {
    const { context } = this.document;
    this.page.node.addAnnot(context.register(context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: rect,
      Border: [0, 0, 0],
      A: { S: "URI", URI: PDFString.of(address.replace(/[\\()]/g, "\\$&")) },
    })));
  }

  /** Adds the bookmarks and returns what the user should know. */
  finish(): Message[] {
    setOutline(this.document, this.outline);
    if (this.missing.size === 0) return [];
    const listed = [...this.missing].slice(0, MAX_LISTED_CHARACTERS).join(" ");
    const characters = this.missing.size > MAX_LISTED_CHARACTERS ? `${listed} …` : listed;
    return [message("text-to-pdf.missing-characters", { characters })];
  }
}
