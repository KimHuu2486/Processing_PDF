import {
  decodePDFRawStream,
  PDFArray,
  type PDFContext,
  PDFDict,
  PDFFlateStream,
  PDFName,
  PDFNull,
  PDFNumber,
  type PDFObject,
  type PDFPageLeaf,
  PDFRawStream,
  PDFRef,
  PDFStream,
} from "@cantoo/pdf-lib";

import {
  decodeNameEscapes,
  findResourceNames,
  type ResourceCategory,
  type ResourceNames,
  UnsafeContentError,
} from "./contentStream";

const name = (value: string): PDFName => PDFName.of(value);

const RESOURCES = name("Resources");
const SUBTYPE = name("Subtype");
const CONTENTS = name("Contents");
const COLOR_SPACE = name("ColorSpace");
const IMAGE = name("Image");

const CATEGORIES: readonly ResourceCategory[] = [
  "ColorSpace", "ExtGState", "Font", "Pattern", "Properties", "Shading", "XObject",
];
/** Used without being named, whenever content uses a device color space. */
const DEFAULT_COLOR_SPACES = ["DefaultGray", "DefaultRGB", "DefaultCMYK"];

/** The entries of a resource dictionary to keep, per category. */
export interface UsedResources {
  readonly entries: ReadonlyMap<ResourceCategory, ReadonlySet<PDFName>>;
  /** False if unreadable content forced unused entries to be kept too. */
  readonly complete: boolean;
}

/** Follows references, including references to references. */
export function resolve(
  context: PDFContext,
  value: PDFObject | undefined,
): PDFObject | undefined {
  const seen = new Set<PDFObject>();
  let current = value;
  while (current instanceof PDFRef) {
    if (seen.has(current)) return undefined;
    seen.add(current);
    current = context.lookup(current);
  }
  return current === PDFNull ? undefined : current;
}

/** Content together with the dictionaries in which its names are looked up. */
interface Content {
  /** Identifies the content; a page or a stream. */
  readonly key: PDFObject;
  readonly streams: readonly PDFStream[];
  readonly lookup: readonly PDFDict[];
  /** For nested content that has no resources of its own. */
  readonly inherited: readonly PDFDict[];
}

/**
 * Works out which resources are needed to render pages, forms, patterns and
 * Type 3 fonts. Only reads the document.
 */
export class ResourceUsage {
  /** Undefined marks content that could not be read. */
  private readonly names = new Map<PDFObject, ResourceNames | undefined>();

  constructor(private readonly context: PDFContext) {}

  /** Everything the page draws, including nested content that borrows from it. */
  ofPage(
    page: PDFPageLeaf,
    resources: PDFDict,
    appearances: readonly PDFStream[],
  ): UsedResources {
    const contents = this.resolve(page.get(CONTENTS));
    const streams =
      contents instanceof PDFArray
        ? contents.asArray().map((item) => this.resolve(item))
        : [contents];
    const own = [resources];
    const roots: Content[] = [{
      key: page,
      streams: streams.filter((item) => item instanceof PDFStream),
      lookup: own,
      inherited: own,
    }];
    for (const appearance of appearances) {
      // Some viewers let an appearance without resources use the page's.
      if (!this.dict(appearance.dict.get(RESOURCES))) {
        roots.push({ key: appearance, streams: [appearance], lookup: own, inherited: own });
      }
    }
    return this.collect(roots, resources);
  }

  /** What a form, pattern, glyph or Type 3 font needs from its own resources. */
  ofOwner(owner: PDFStream | PDFDict, resources: PDFDict): UsedResources {
    const own = [resources];
    const roots =
      owner instanceof PDFStream
        ? [{ key: owner, streams: [owner], lookup: own, inherited: own }]
        : this.glyphs(owner, own, own);
    return this.collect(roots, resources);
  }

  private resolve(value: PDFObject | undefined): PDFObject | undefined {
    return resolve(this.context, value);
  }

  private dict(value: PDFObject | undefined): PDFDict | undefined {
    const object = this.resolve(value);
    return object instanceof PDFDict ? object : undefined;
  }

  private collect(roots: readonly Content[], target: PDFDict): UsedResources {
    const entries = new Map<ResourceCategory, Set<PDFName>>();
    let complete = true;
    const pending = [...roots];
    // Content without resources of its own can mean something else elsewhere.
    const visited = new Map<PDFObject, Set<PDFDict>>();
    const visit = (object: PDFObject, scope: PDFDict): boolean => {
      const scopes = visited.get(object);
      if (scopes?.has(scope)) return false;
      if (scopes) scopes.add(scope);
      else visited.set(object, new Set([scope]));
      return true;
    };

    /** `wanted` undefined means every entry. */
    const keep = (
      category: ResourceCategory,
      wanted: ReadonlySet<string> | undefined,
      lookup: readonly PDFDict[],
      inherited: readonly PDFDict[],
    ): void => {
      const uses = [{ category, wanted, lookup }];
      for (let next = uses.pop(); next; next = uses.pop()) {
        for (const resources of next.lookup) {
          const group = this.dict(resources.get(name(next.category)));
          if (!group) continue;
          for (const key of this.matchingKeys(group, next.wanted)) {
            if (resources === target) {
              const kept = entries.get(next.category);
              if (kept) kept.add(key);
              else entries.set(next.category, new Set([key]));
            }
            const value = this.resolve(group.get(key));
            if (!value || !visit(value, inherited[0])) continue;
            const { contents, colorSpaces } = this.children(next.category, value, inherited);
            for (const content of contents) pending.push(content);
            if (colorSpaces.size > 0) {
              uses.push({ category: "ColorSpace", wanted: colorSpaces, lookup: inherited });
            }
          }
        }
      }
    };

    const seenContent = new Map<PDFObject, Set<PDFDict>>();
    for (let content = pending.pop(); content; content = pending.pop()) {
      const scopes = seenContent.get(content.key) ?? new Set();
      seenContent.set(content.key, scopes);
      const scope = content.inherited[0];
      if (scopes.has(scope)) continue;
      scopes.add(scope);

      const names = this.read(content);
      if (!names && content.lookup.includes(target)) complete = false;
      for (const category of CATEGORIES) {
        const wanted = names?.get(category);
        if (!names || wanted) keep(category, wanted, content.lookup, content.inherited);
      }
    }
    keep("ColorSpace", new Set(DEFAULT_COLOR_SPACES), [target], [target]);
    // Nothing unused can remain in a dictionary without entries.
    return { entries, complete: complete || entries.size === 0 };
  }

  private matchingKeys(
    group: PDFDict,
    wanted: ReadonlySet<string> | undefined,
  ): PDFName[] {
    if (!wanted) return group.keys();
    // The common case first: most names are plain and unique in the pool.
    const keys: PDFName[] = [];
    for (const wantedName of wanted) {
      const key = name(wantedName);
      if (!wantedName.includes("#") && group.has(key)) keys.push(key);
    }
    if (keys.length === wanted.size) return keys;
    return group.keys().filter((key) => {
      // pdf-lib leaves lower-case escapes undecoded, so decode those as well.
      const once = decodeNameEscapes(key.asString().slice(1));
      return wanted.has(once) || wanted.has(decodeNameEscapes(once));
    });
  }

  private children(
    category: ResourceCategory,
    value: PDFObject,
    inherited: readonly PDFDict[],
  ): { contents: Content[]; colorSpaces: Set<string> } {
    const contents: Content[] = [];
    const colorSpaces = new Set<string>();
    const dict = value instanceof PDFStream ? value.dict : value;
    const addColorSpace = (item: PDFObject | undefined): void => {
      const queue = [item];
      const seen = new Set<PDFObject>();
      for (let index = 0; index < queue.length; index += 1) {
        const part = this.resolve(queue[index]);
        if (part instanceof PDFName) {
          colorSpaces.add(decodeNameEscapes(part.asString().slice(1)));
        } else if (part instanceof PDFArray && !seen.has(part)) {
          seen.add(part);
          for (const nested of part.asArray()) queue.push(nested);
        }
      }
    };
    const addContent = (stream: PDFObject | undefined): void => {
      if (!(stream instanceof PDFStream)) return;
      addColorSpace(this.dict(stream.dict.get(name("Group")))?.get(name("CS")));
      const own = this.dict(stream.dict.get(RESOURCES));
      contents.push({
        key: stream,
        streams: [stream],
        lookup: own ? [own] : inherited,
        inherited: own ? this.nest(own, inherited) : inherited,
      });
    };
    const addFont = (font: PDFDict | undefined): void => {
      if (!font || this.resolve(font.get(SUBTYPE)) !== name("Type3")) return;
      const own = this.dict(font.get(RESOURCES));
      const glyphs = this.glyphs(
        font,
        own ? [own] : inherited,
        own ? this.nest(own, inherited) : inherited,
      );
      for (const glyph of glyphs) contents.push(glyph);
    };
    const addGraphicsState = (state: PDFDict | undefined): void => {
      if (!state) return;
      addContent(this.resolve(this.dict(state.get(name("SMask")))?.get(name("G"))));
      const font = this.resolve(state.get(name("Font")));
      if (font instanceof PDFArray && font.size() > 0) addFont(this.dict(font.get(0)));
    };

    if (category === "ColorSpace") {
      addColorSpace(value);
    } else if (dict instanceof PDFDict) {
      switch (category) {
        case "XObject":
          if (this.resolve(dict.get(SUBTYPE)) === IMAGE) addColorSpace(dict.get(COLOR_SPACE));
          else addContent(value);
          break;
        case "Pattern": {
          addContent(value);
          const shading = this.resolve(dict.get(name("Shading")));
          addColorSpace(
            (shading instanceof PDFStream ? shading.dict : this.dict(shading))?.get(COLOR_SPACE),
          );
          addGraphicsState(this.dict(dict.get(name("ExtGState"))));
          break;
        }
        case "Shading":
          addColorSpace(dict.get(COLOR_SPACE));
          break;
        case "Font":
          addFont(dict);
          break;
        case "ExtGState":
          addGraphicsState(dict);
          break;
      }
    }
    return { contents, colorSpaces };
  }

  /** Nested content can fall back to its caller's resources and the page's. */
  private nest(own: PDFDict, inherited: readonly PDFDict[]): readonly PDFDict[] {
    const page = inherited[inherited.length - 1];
    return own === page ? [own] : [own, page];
  }

  /** Any glyph may be shown, so all of them count. */
  private glyphs(
    font: PDFDict,
    lookup: readonly PDFDict[],
    inherited: readonly PDFDict[],
  ): Content[] {
    const procedures = this.dict(font.get(name("CharProcs")));
    const contents: Content[] = [];
    for (const value of procedures?.values() ?? []) {
      const stream = this.resolve(value);
      if (stream instanceof PDFStream) {
        contents.push({ key: stream, streams: [stream], lookup, inherited });
      }
    }
    return contents;
  }

  private read(content: Content): ResourceNames | undefined {
    if (this.names.has(content.key)) return this.names.get(content.key);
    let names: ResourceNames | undefined;
    try {
      names = findResourceNames(content.streams.map((stream) => this.decode(stream)));
    } catch {
      // Unsupported or damaged data; the caller keeps the resources instead.
      names = undefined;
    }
    this.names.set(content.key, names);
    return names;
  }

  private decode(stream: PDFStream): Uint8Array {
    if (stream instanceof PDFFlateStream) return stream.getUnencodedContents();
    if (!(stream instanceof PDFRawStream) || stream.dict.has(name("F"))) {
      throw new UnsafeContentError("content is not in the file");
    }
    const parameters = this.resolve(stream.dict.get(name("DecodeParms")));
    const list = parameters instanceof PDFArray ? parameters.asArray() : [parameters];
    for (const item of list) {
      // pdf-lib ignores predictors, which would yield wrong bytes.
      const predictor = this.resolve(this.dict(item)?.get(name("Predictor")));
      if (predictor instanceof PDFNumber && predictor.asNumber() > 1) {
        throw new UnsafeContentError("unsupported predictor");
      }
    }
    return decodePDFRawStream(stream).decode();
  }
}
