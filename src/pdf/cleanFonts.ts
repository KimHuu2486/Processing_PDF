import { PDFArray, PDFDict, type PDFDocument, PDFName, type PDFObject, PDFStream } from "@cantoo/pdf-lib";

import { join, stringBytes, type StringRange, visitOperators } from "./contentStream";
import { annotationsOf } from "./flattenAnnotations";
import { concat, latin1Bytes } from "./fontBytes";
import { UsedFont } from "./fontCleaner";
import { resolve } from "./pageResources";
import { reachableObjects } from "./reachable";
import { decodeStream, nameText } from "./streams";

const name = (value: string) => PDFName.of(value);
const MAX_DEPTH = 24;

class UnreadableTextError extends Error {}

/** A string that content shows, and the font it is shown with. */
interface Shown extends StringRange {
  readonly font: UsedFont;
  readonly codes: readonly number[];
}

/** One content stream, or the joined streams of a page. */
interface Content {
  readonly bytes: Uint8Array;
  readonly shown: Map<number, Shown>;
  readonly fonts: Set<UsedFont>;
  /** True if it borrows a font or resources, so that it can mean something else in another place. */
  borrows: boolean;
}

interface Scope {
  /** Where names are looked up, nearest first. */
  readonly resources: readonly PDFDict[];
  /** How many of them belong to the content itself. */
  readonly own: number;
}

export interface FontCleaning {
  /** Pages with text whose fonts cannot be cleaned with certainty. */
  readonly unsafe: ReadonlySet<number>;
  /** For each cleaned font with a program of its own, the pages that show it. */
  readonly rewritten: readonly ReadonlySet<number>[];
}

/**
 * Reduces every font of the document to the characters that its pages show, and
 * writes the text again with the new character codes.
 */
class FontCleaner {
  private readonly unsafe = new Set<number>();
  private readonly fonts = new Map<PDFDict, UsedFont>();
  private readonly contents = new Map<PDFObject, Content>();
  private widensSpaces = false;

  constructor(private readonly document: PDFDocument) {}

  run(indices: Iterable<number>): FontCleaning {
    const { context } = this.document;
    const pages = new Map<number, Content>();
    for (const index of indices) {
      try {
        pages.set(index, this.readPage(index));
      } catch {
        // Whatever cannot be read cannot be cleaned either.
        this.unsafe.add(index);
      }
    }
    const encoders = new Map<UsedFont, (codes: readonly number[]) => Uint8Array>();
    const rewritten: ReadonlySet<number>[] = [];
    let count = 0;
    for (const font of this.fonts.values()) {
      const hadProgram = this.hasProgram(font.dict);
      try {
        const encode = font.clean({ tag: tagOf(count), keepsSpaceCode: this.widensSpaces });
        if (encode) encoders.set(font, encode);
        if (hadProgram) rewritten.push(font.pages);
        count += 1;
      } catch {
        font.pages.forEach((index) => this.unsafe.add(index));
      }
    }
    if (this.unsafe.size > 0) return { unsafe: this.unsafe, rewritten: [] };

    // Fonts that are only listed, but never shown.
    for (const object of reachableObjects(this.document).values()) {
      const pending = [object];
      for (let value = pending.pop(); value; value = pending.pop()) {
        if (value instanceof PDFArray) pending.push(...value.asArray());
        else if (value instanceof PDFStream) pending.push(value.dict);
        else if (value instanceof PDFDict) {
          if (this.isFont(value) && !this.fonts.has(value)) {
            const unused = new UsedFont(context, value);
            unused.clean({ tag: "", keepsSpaceCode: false });
            this.fonts.set(value, unused);
          } else pending.push(...value.values());
        }
      }
    }
    for (const [index, content] of pages) {
      const bytes = rewrite(content, encoders);
      if (bytes) this.document.getPage(index).node.set(name("Contents"), context.register(context.flateStream(bytes)));
    }
    for (const [owner, content] of this.contents) {
      const bytes = owner instanceof PDFStream ? rewrite(content, encoders) : undefined;
      if (bytes) this.replaceContent(owner as PDFStream, bytes);
    }
    return { unsafe: this.unsafe, rewritten };
  }

  /** True if a font has a text or a glyph name for a character that no page shows. */
  hasUnused(indices: Iterable<number>): boolean {
    for (const index of indices) this.readPage(index);
    return [...this.fonts.values()].some((font) => font.hasUnused());
  }

  private replaceContent(stream: PDFStream, bytes: Uint8Array): void {
    const { context } = this.document;
    const ref = context.getObjectRef(stream);
    if (!ref) throw new Error("Stream without a number");
    const replacement = context.flateStream(bytes);
    for (const [key, value] of stream.dict.entries()) {
      if (!["Filter", "DecodeParms", "Length", "DL"].includes(nameText(key) ?? "")) replacement.dict.set(key, value);
    }
    context.assign(ref, replacement);
  }

  private resolve(value: PDFObject | undefined): PDFObject | undefined {
    return resolve(this.document.context, value);
  }
  private dict(value: PDFObject | undefined): PDFDict | undefined {
    const object = this.resolve(value);
    return object instanceof PDFDict ? object : undefined;
  }

  private isFont(dict: PDFDict): boolean {
    const kind = nameText(this.resolve(dict.get(name("Subtype")))) ?? "";
    return ["Type0", "Type1", "MMType1", "TrueType", "Type3"].includes(kind) &&
      (this.resolve(dict.get(name("Type"))) === name("Font") || ["BaseFont", "FontDescriptor", "CharProcs"].some((key) => dict.has(name(key))));
  }

  private hasProgram(font: PDFDict): boolean {
    const descendants = this.resolve(font.get(name("DescendantFonts")));
    const holder = descendants instanceof PDFArray ? this.dict(descendants.get(0)) : font;
    const descriptor = this.dict(holder?.get(name("FontDescriptor")));
    return ["FontFile", "FontFile2", "FontFile3"].some((key) => descriptor?.has(name(key)));
  }

  private fontOf(dict: PDFDict): UsedFont {
    let font = this.fonts.get(dict);
    if (!font) {
      font = new UsedFont(this.document.context, dict);
      this.fonts.set(dict, font);
    }
    return font;
  }

  // --- Reading ------------------------------------------------------------------

  private readPage(index: number): Content {
    const page = this.document.getPage(index);
    const listed = this.resolve(page.node.get(name("Contents")));
    const streams = (listed instanceof PDFArray ? listed.asArray().map((item) => this.resolve(item)) : [listed]).filter(
      (item): item is PDFStream => item instanceof PDFStream,
    );
    const resources = this.dict(page.node.getInheritableAttribute(name("Resources")));
    const scope: Scope = { resources: resources ? [resources] : [], own: 1 };
    const bytes = join(streams.map((stream) => decodeStream(this.document.context, stream).bytes), [10]);
    const content: Content = { bytes, shown: new Map(), fonts: new Set(), borrows: false };
    this.follow(content, scope, undefined, []);
    for (const { dict } of annotationsOf(page)) {
      const pending = this.dict(dict.get(name("AP")))?.values() ?? [];
      for (let value = this.resolve(pending.pop()); value; value = this.resolve(pending.pop())) {
        if (value instanceof PDFStream) this.enter(content, value, scope, undefined, []);
        else if (value instanceof PDFDict) pending.push(...value.values());
      }
    }
    content.fonts.forEach((font) => font.pages.add(index));
    return content;
  }

  /** Reads content that other content draws. */
  private enter(from: Content, stream: PDFStream, scope: Scope, font: UsedFont | undefined, active: readonly PDFStream[], ownResources?: PDFDict): void {
    if (active.includes(stream)) return;
    if (active.length >= MAX_DEPTH) throw new UnreadableTextError("Nested too deeply");
    const own = this.dict(stream.dict.get(name("Resources"))) ?? ownResources;
    const outer = scope.resources.at(-1);
    let content = this.contents.get(stream);
    if (!content || content.borrows) {
      content ??= { bytes: decodeStream(this.document.context, stream).bytes, shown: new Map(), fonts: new Set(), borrows: false };
      this.contents.set(stream, content);
      this.follow(content, { resources: own ? [own, ...(outer && outer !== own ? [outer] : [])] : scope.resources, own: own ? 1 : 0 }, font, [...active, stream]);
    }
    content.fonts.forEach((item) => from.fonts.add(item));
    // Names that one content borrows can come from yet another one around it.
    if (content.borrows && this.contents.has(active.at(-1) as PDFObject)) from.borrows = true;
  }

  private follow(content: Content, scope: Scope, start: UsedFont | undefined, active: readonly PDFStream[]): void {
    const { context } = this.document;
    let font = start;
    /** True while the font is one that the caller had chosen. */
    let isBorrowed = true;
    const saved: [UsedFont | undefined, boolean][] = [];
    const lookUp = (category: string, wanted: string): PDFObject | undefined => {
      for (const [position, resources] of scope.resources.entries()) {
        const group = this.dict(resources.get(name(category)));
        const key = group?.keys().find((item) => nameText(item) === wanted);
        const value = this.resolve(key && group?.get(key));
        if (!value) continue;
        if (position >= scope.own) content.borrows = true;
        return value;
      }
      return undefined;
    };
    const show = (range: StringRange) => {
      const bytes = stringBytes(content.bytes, range);
      if (bytes.length === 0) return;
      if (!font) throw new UnreadableTextError("Text without a font");
      if (isBorrowed) content.borrows = true;
      const codes = font.show(bytes);
      const known = content.shown.get(range.start);
      if (known && known.font !== font) throw new UnreadableTextError("Text with a font that depends on the page");
      content.shown.set(range.start, { start: range.start, end: range.end, font, codes });
      content.fonts.add(font);
      if (!font.isType3) return;
      for (const code of new Set(codes)) {
        const procedure = font.glyphProcedure(code);
        if (procedure) this.enter(content, procedure, scope, undefined, active, this.dict(font.dict.get(name("Resources"))));
      }
    };

    visitOperators(content.bytes, (operator, operands) => {
      const last = operands.at(-1);
      switch (operator) {
        case "q":
          saved.push([font, isBorrowed]);
          break;
        case "Q":
          [font, isBorrowed] = saved.pop() ?? [font, isBorrowed];
          break;
        case "Tf": {
          const chosen = operands.at(-2);
          const dict = chosen?.kind === "name" ? lookUp("Font", chosen.value) : undefined;
          font = dict instanceof PDFDict ? this.fontOf(dict) : undefined;
          isBorrowed = false;
          break;
        }
        case "Tj": case "'": case "\"":
          if (operator === "\"") this.widensSpaces = true;
          if (last?.kind !== "string") throw new UnreadableTextError("Text without a string");
          show(last);
          break;
        case "TJ":
          if (last?.kind !== "compound") throw new UnreadableTextError("Text without a list");
          last.strings.forEach(show);
          break;
        case "Tw":
          if (last?.kind !== "number" || last.value !== 0) this.widensSpaces = true;
          break;
        case "Do": {
          const object = last?.kind === "name" ? lookUp("XObject", last.value) : undefined;
          if (object instanceof PDFStream && nameText(this.resolve(object.dict.get(name("Subtype")))) !== "Image") {
            this.enter(content, object, scope, font, active);
          }
          break;
        }
        case "scn": case "SCN": {
          const pattern = last?.kind === "name" ? lookUp("Pattern", last.value) : undefined;
          if (pattern instanceof PDFStream) this.enter(content, pattern, scope, undefined, active);
          break;
        }
        case "gs": {
          const state = last?.kind === "name" ? lookUp("ExtGState", last.value) : undefined;
          if (!(state instanceof PDFDict)) break;
          const chosen = resolve(context, state.get(name("Font")));
          if (chosen instanceof PDFArray) {
            const dict = this.dict(chosen.get(0));
            font = dict && this.fontOf(dict);
            isBorrowed = false;
          }
          const mask = this.resolve(this.dict(state.get(name("SMask")))?.get(name("G")));
          if (mask instanceof PDFStream) this.enter(content, mask, scope, font, active);
        }
      }
    });
  }
}

/** The content with its strings in the new codes. Undefined if nothing changes. */
function rewrite({ bytes, shown }: Content, encoders: ReadonlyMap<UsedFont, (codes: readonly number[]) => Uint8Array>): Uint8Array | undefined {
  const parts: Uint8Array[] = [];
  let position = 0;
  for (const { start, end, font, codes } of [...shown.values()].sort((a, b) => a.start - b.start)) {
    const encoded = encoders.get(font)?.(codes);
    if (!encoded) continue;
    parts.push(bytes.subarray(position, start), latin1Bytes(`<${Array.from(encoded, (byte) => byte.toString(16).padStart(2, "0")).join("")}>`));
    position = end;
  }
  return parts.length > 0 ? concat([...parts, bytes.subarray(position)]) : undefined;
}

/** AAAAAA, AAAAAB and so on. Tags of other programs can be computed from the characters. */
function tagOf(index: number): string {
  let tag = "";
  for (let rest = index; tag.length < 6; rest = Math.floor(rest / 26)) tag = String.fromCharCode(65 + (rest % 26)) + tag;
  return tag;
}

/**
 * Removes from the fonts of these pages all characters that they do not show:
 * outlines, names, widths and texts. If any page is unsafe the document is left
 * half done, and must be made again without it.
 */
export const cleanFonts = (document: PDFDocument, indices: Iterable<number>): FontCleaning => new FontCleaner(document).run(indices);

/** Reads a finished document again. Throws if its text cannot be read. */
export const hasUnusedCharacters = (document: PDFDocument, indices: Iterable<number>): boolean => new FontCleaner(document).hasUnused(indices);
