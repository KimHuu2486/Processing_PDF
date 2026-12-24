import {
  PDFArray,
  PDFDict,
  type PDFDocument,
  PDFHexString,
  PDFInvalidObject,
  PDFName,
  PDFNull,
  PDFNumber,
  type PDFObject,
  PDFPage,
  PDFPageLeaf,
  PDFRef,
  PDFStream,
  PDFString,
} from "@cantoo/pdf-lib";

import { PdfToolError } from "./errors";
import { resolve, ResourceUsage, type UsedResources } from "./pageResources";

export type PageCopyWarningCode =
  /** A link or action no longer has a destination in the output. */
  | "link-target-removed"
  /** Form widgets were copied without the document's interactive form. */
  | "form-detached"
  /** The page belonged to a structure tree, which is not copied. */
  | "structure-removed"
  /** The page belonged to an article thread, which is not copied. */
  | "article-thread-removed"
  /** Application-private or unrecognized page data was left out. */
  | "page-data-removed"
  /**
   * Some content could not be read, so resources that the page may not use were
   * kept. They can include images or text of removed pages.
   */
  | "unused-resources-kept"
  /** Another reference led outside the selected pages. */
  | "reference-removed";

export interface PageCopyWarning {
  code: PageCopyWarningCode;
  /** Zero-based page index in the source document. */
  pageIndex: number;
}

export interface PageCopyResult {
  /** One page per requested index, in order. Each must be added to the target. */
  pages: PDFPage[];
  warnings: PageCopyWarning[];
}

const name = (value: string): PDFName => PDFName.of(value);
const names = (...values: string[]): Set<PDFName> => new Set(values.map(name));

const TYPE = name("Type");
const SUBTYPE = name("Subtype");
const S = name("S");
const D = name("D");
const F = name("F");
const P = name("P");
const T = name("T");
const NEXT = name("Next");
const KIDS = name("Kids");
const PARENT = name("Parent");
const DEST = name("Dest");
const DESTS = name("Dests");
const ANNOTS = name("Annots");
const CONTENTS = name("Contents");
const MEDIA_BOX = name("MediaBox");
const POPUP = name("Popup");
const WIDGET = name("Widget");
const IMAGE = name("Image");
const TYPE_3 = name("Type3");
const GO_TO = name("GoTo");
const THREAD = name("Thread");
const RESOURCES = name("Resources");
const PROC_SET = name("ProcSet");
const PIECE_INFO = name("PieceInfo");
const STRUCT_PARENT = name("StructParent");
const STRUCT_PARENTS = name("StructParents");
const STRUCTURE_DESTINATION = name("SD");
const BEAD = name("B");

const INHERITABLE_PAGE_KEYS = names("Resources", "MediaBox", "CropBox", "Rotate");
/** Page entries that are copied. Everything else is left out. */
const PAGE_KEYS = names(
  "Type", "Resources", "MediaBox", "CropBox", "BleedBox", "TrimBox", "ArtBox",
  "BoxColorInfo", "Contents", "Rotate", "Group", "Thumb", "Annots", "Dur",
  "Trans", "AA", "Metadata", "LastModified", "PZ", "Tabs", "UserUnit", "VP",
  "AF", "OutputIntents", "PresSteps",
);
/** Kept only when the whole document is copied: they may describe any page. */
const WHOLE_DOCUMENT_PAGE_KEYS = names("PieceInfo", "SeparationInfo");
/** Entries whose contents may refer to the page they are on. */
const PAGE_BOUND_KEYS = names("Annots", "AA", "PresSteps");
/** Catalog entries that pages can legitimately share. */
const SHAREABLE_CATALOG_KEYS = names("OutputIntents", "AF", "OpenAction");

const RESOURCE_CATEGORIES = names(
  "ColorSpace", "ExtGState", "Font", "Pattern", "Properties", "Shading", "XObject",
);

const PAGE_TYPES = names("Page", "Template");
const DOCUMENT_TYPES = names(
  "Pages", "Catalog", "StructTreeRoot", "StructElem", "MCR", "OBJR", "Thread",
  "Bead", "DPart", "DPartRoot", "Outlines",
);
/** Dictionaries with no tie to a page, so duplicated pages can share them. */
const PAGE_INDEPENDENT_TYPES = names("Font", "OCG", "OCMD", "Filespec");
const FIELD_TYPES = names("Btn", "Tx", "Ch", "Sig");
const ANNOTATION_SUBTYPES = names(
  "Text", "Link", "FreeText", "Line", "Square", "Circle", "Polygon", "PolyLine",
  "Highlight", "Underline", "Squiggly", "StrikeOut", "Stamp", "Caret", "Ink",
  "Popup", "FileAttachment", "Sound", "Movie", "Widget", "Screen",
  "PrinterMark", "TrapNet", "Watermark", "3D", "Redact", "Projection", "RichMedia",
);

type Container = PDFDict | PDFArray | PDFStream;

function isContainer(object: PDFObject | undefined): object is Container {
  return (
    object instanceof PDFDict ||
    object instanceof PDFArray ||
    object instanceof PDFStream
  );
}

function isPageLike(object: PDFObject): boolean {
  if (object instanceof PDFPageLeaf) return true;
  const dict = object instanceof PDFStream ? object.dict : object;
  if (!(dict instanceof PDFDict)) return false;
  const type = resolve(dict.context, dict.get(TYPE));
  if (type instanceof PDFName) return PAGE_TYPES.has(type);
  return (
    dict === object &&
    dict.has(MEDIA_BOX) &&
    (dict.has(CONTENTS) || dict.has(PARENT) || dict.has(ANNOTS))
  );
}

/**
 * Throws if any of the objects is, or directly contains, a page that is not in
 * `pages`. pdf-lib writes every indirect object, reachable or not.
 */
function assertOnlyPages(
  objects: Iterable<PDFObject>,
  pages: ReadonlySet<PDFObject>,
): void {
  const pending = [...objects];
  const seen = new Set<PDFObject>();
  while (pending.length > 0) {
    const object = pending.pop();
    if (!isContainer(object) || seen.has(object)) continue;
    seen.add(object);
    if (isPageLike(object) && !pages.has(object)) {
      throw new PdfToolError("processing-failed", undefined, "orphan-page-object");
    }
    const children =
      object instanceof PDFArray
        ? object.asArray()
        : (object instanceof PDFStream ? object.dict : object).values();
    for (const child of children) pending.push(child);
  }
}

/**
 * Fails closed if saving the document would write a page that is not in its
 * page tree.
 */
export function assertNoOrphanPages(document: PDFDocument): void {
  assertOnlyPages(
    document.context.enumerateIndirectObjects().map(([, object]) => object),
    new Set(document.getPages().map((page) => page.node)),
  );
}

/** Where copies are remembered, and which output page they belong to. */
interface Scope {
  readonly copies: Map<PDFObject, PDFObject>;
  readonly node?: PDFPageLeaf;
  readonly ref?: PDFRef;
}

interface Task {
  readonly original: Container;
  readonly copy: Container;
  readonly scope: Scope;
}

/**
 * Copies the selected pages and nothing that belongs to the others.
 *
 * Unlike pdf-lib's own copier this decides per reference: pages map to their
 * selected copy or disappear, document-wide structures are never entered, and
 * traversal uses a queue so that cycles and deep nesting are harmless.
 */
class SelectedPageCopier {
  private readonly nodes: PDFPageLeaf[];
  private readonly shared: Scope = { copies: new Map() };
  /** Output instances of every selected page; the first is the link target. */
  private readonly instances = new Map<PDFObject, Scope[]>();
  private readonly removesPages: boolean;
  /** Objects owned by removed pages or by the document as a whole. */
  private readonly forbidden = new Set<PDFObject>();
  /** Annotations of selected pages, with the pages that list them. */
  private readonly annotationOwners = new Map<PDFObject, PDFPageLeaf[]>();
  private readonly annotationCopies = new Map<PDFObject, PDFRef[]>();
  /** Form fields above a selected widget. */
  private readonly fields = new Set<PDFObject>();
  private readonly staged: [PDFRef, PDFObject][] = [];
  private readonly queue: Task[] = [];
  private readonly warnings = new Map<string, PageCopyWarning>();
  private readonly usage: ResourceUsage;
  private nameTree: Map<string, PDFObject> | undefined;
  private pageIndex = 0;

  constructor(
    private readonly source: PDFDocument,
    private readonly indices: readonly number[],
    private readonly target: PDFDocument,
  ) {
    this.usage = new ResourceUsage(source.context);
    this.nodes = source.getPages().map((page) => page.node);
    for (const index of indices) {
      if (!Number.isInteger(index) || index < 0 || index >= this.nodes.length) {
        throw new PdfToolError("invalid-input", undefined, "page-index-out-of-range");
      }
    }
    const selected = new Set(indices.map((index) => this.nodes[index]));
    this.removesPages = this.nodes.some((node) => !selected.has(node));
    this.collectAnnotations(selected);
    this.collectForbidden(selected);
    this.collectPopups();
    this.collectFields();
  }

  run(): PageCopyResult {
    const uses = new Map<PDFPageLeaf, number>();
    for (const index of this.indices) {
      const node = this.nodes[index];
      uses.set(node, (uses.get(node) ?? 0) + 1);
    }
    // Every output page needs its reference before the first link is copied.
    const scopes = this.indices.map((index): Scope => {
      const node = this.nodes[index];
      const scope: Scope = {
        copies: uses.get(node) === 1 ? this.shared.copies : new Map(),
        node,
        ref: this.target.context.nextRef(),
      };
      const existing = this.instances.get(node);
      if (existing) existing.push(scope);
      else this.instances.set(node, [scope]);
      return scope;
    });

    const pageNodes = scopes.map((scope, position) => {
      this.pageIndex = this.indices[position];
      const copy = this.copyPage(scope);
      this.drain();
      return copy;
    });
    this.rebuildFieldKids();

    assertOnlyPages(
      this.staged.map(([, object]) => object),
      new Set(pageNodes),
    );
    for (const [ref, object] of this.staged) {
      this.target.context.assign(ref, object);
    }
    return {
      pages: pageNodes.map((node, position) =>
        PDFPage.of(node, scopes[position].ref as PDFRef, this.target),
      ),
      warnings: [...this.warnings.values()],
    };
  }

  private resolve(value: PDFObject | undefined): PDFObject | undefined {
    return resolve(this.source.context, value);
  }

  private resolveDict(value: PDFObject | undefined): PDFDict | undefined {
    const object = this.resolve(value);
    return object instanceof PDFDict ? object : undefined;
  }

  private resolveItems(value: PDFObject | undefined): PDFObject[] {
    const object = this.resolve(value);
    return object instanceof PDFArray ? object.asArray() : [];
  }

  private warn(code: PageCopyWarningCode): void {
    this.warnings.set(`${this.pageIndex}:${code}`, {
      code,
      pageIndex: this.pageIndex,
    });
  }

  // --- What belongs to whom -------------------------------------------------

  private collectAnnotations(selected: ReadonlySet<PDFPageLeaf>): void {
    for (const node of selected) {
      for (const item of this.resolveItems(node.get(ANNOTS))) {
        const annotation = this.resolveDict(item);
        if (!annotation || isPageLike(annotation)) continue;
        const owners = this.annotationOwners.get(annotation);
        if (owners) owners.push(node);
        else this.annotationOwners.set(annotation, [node]);
      }
    }
  }

  private collectForbidden(selected: ReadonlySet<PDFPageLeaf>): void {
    const rendered = (node: PDFPageLeaf): (PDFObject | undefined)[] => [
      this.resolve(node.get(CONTENTS)),
      ...this.resolveItems(node.get(CONTENTS)).map((item) => this.resolve(item)),
      this.resolve(node.get(ANNOTS)),
      ...this.resolveItems(node.get(ANNOTS)).map((item) => this.resolve(item)),
    ];
    const forbid = (object: PDFObject | undefined): void => {
      if (isContainer(object)) this.forbidden.add(object);
    };

    for (const node of this.nodes) {
      if (selected.has(node)) continue;
      forbid(node);
      rendered(node).forEach(forbid);
      forbid(this.resolve(node.get(name("Metadata"))));
      forbid(this.resolve(node.get(name("Thumb"))));
      forbid(this.resolve(node.get(PIECE_INFO)));
    }
    // The document's own trees lead to every page.
    const { catalog } = this.source;
    forbid(catalog);
    forbid(this.resolve(this.source.context.trailerInfo.Info));
    for (const [key, value] of catalog.entries()) {
      if (!SHAREABLE_CATALOG_KEYS.has(key)) forbid(this.resolve(value));
    }
    for (const node of this.nodes) {
      let parent = this.resolveDict(node.get(PARENT));
      while (parent && !this.forbidden.has(parent)) {
        this.forbidden.add(parent);
        parent = this.resolveDict(parent.get(PARENT));
      }
    }
    // Resource dictionaries are rebuilt per page, never copied as a whole.
    if (this.removesPages) {
      for (const node of this.nodes) {
        const resources = this.resolveDict(this.pageValue(node, RESOURCES));
        if (!resources || this.forbidden.has(resources)) continue;
        forbid(resources);
        for (const category of RESOURCE_CATEGORIES) {
          forbid(this.resolveDict(resources.get(category)));
        }
      }
    }
    // Pages may show the same header stream or annotation as a removed page.
    for (const node of selected) {
      this.forbidden.delete(node);
      for (const object of rendered(node)) {
        if (object) this.forbidden.delete(object);
      }
    }
  }

  /** Popups are sometimes reachable only through their parent annotation. */
  private collectPopups(): void {
    for (const [annotation, owners] of [...this.annotationOwners]) {
      const popup = this.resolveDict((annotation as PDFDict).get(POPUP));
      if (
        popup &&
        this.resolve(popup.get(SUBTYPE)) === POPUP &&
        !this.forbidden.has(popup) &&
        !this.annotationOwners.has(popup)
      ) {
        this.annotationOwners.set(popup, owners);
      }
    }
  }

  private collectFields(): void {
    for (const annotation of this.annotationOwners.keys()) {
      const widget = annotation as PDFDict;
      if (this.resolve(widget.get(SUBTYPE)) !== WIDGET) continue;
      let field = this.resolveDict(widget.get(PARENT));
      while (field && !this.fields.has(field) && !this.isForeign(field)) {
        this.fields.add(field);
        field = this.resolveDict(field.get(PARENT));
      }
    }
  }

  private isForeign(object: Container): boolean {
    if (this.forbidden.has(object) || isPageLike(object)) return true;
    const dict = object instanceof PDFStream ? object.dict : object;
    if (!(dict instanceof PDFDict)) return false;
    const type = this.resolve(dict.get(TYPE));
    return type instanceof PDFName && DOCUMENT_TYPES.has(type);
  }

  /** Annotations, fields and outline items that no selected page claims. */
  private isUnclaimed(object: Container): boolean {
    if (!(object instanceof PDFDict)) return false;
    const subtype = this.resolve(object.get(SUBTYPE));
    if (
      this.resolve(object.get(TYPE)) === name("Annot") ||
      (subtype instanceof PDFName &&
        ANNOTATION_SUBTYPES.has(subtype) &&
        object.has(name("Rect")))
    ) {
      return true;
    }
    const fieldType = this.resolve(object.get(name("FT")));
    if (fieldType instanceof PDFName && FIELD_TYPES.has(fieldType)) return true;
    const title = this.resolve(object.get(name("Title")));
    const label = this.resolve(object.get(T));
    const isText = (value: PDFObject | undefined) =>
      value instanceof PDFString || value instanceof PDFHexString;
    return (
      (isText(label) && (object.has(KIDS) || object.has(PARENT))) ||
      (isText(title) && object.has(PARENT))
    );
  }

  // --- Destinations and actions ---------------------------------------------

  private pageRef(node: PDFObject, scope: Scope): PDFRef | undefined {
    return scope.node === node ? scope.ref : this.instances.get(node)?.[0].ref;
  }

  /** Returns an explicit destination, or undefined if its page is not kept. */
  private copyDestination(
    value: PDFObject | undefined,
    scope: Scope,
  ): PDFArray | undefined {
    let destination = this.resolve(value);
    if (destination instanceof PDFName) {
      destination = this.resolve(
        this.resolveDict(this.source.catalog.get(DESTS))?.get(destination),
      );
    } else if (
      destination instanceof PDFString ||
      destination instanceof PDFHexString
    ) {
      destination = this.resolve(this.namedDestinations().get(textKey(destination)));
    }
    if (destination instanceof PDFDict) destination = this.resolve(destination.get(D));
    if (!(destination instanceof PDFArray) || destination.size() === 0) {
      return undefined;
    }

    const [first, ...view] = destination.asArray().slice(0, 6);
    const page = this.resolve(first);
    const node = page instanceof PDFNumber ? this.nodes[page.asNumber()] : page;
    const ref = node && this.pageRef(node, scope);
    if (!ref) return undefined;
    const copy = PDFArray.withContext(this.target.context);
    copy.push(ref);
    for (const item of view) {
      const part = this.resolve(item);
      copy.push(
        part instanceof PDFName || part instanceof PDFNumber ? part.clone() : PDFNull,
      );
    }
    return copy;
  }

  private namedDestinations(): Map<string, PDFObject> {
    if (this.nameTree) return this.nameTree;
    const found = new Map<string, PDFObject>();
    const catalogNames = this.resolveDict(this.source.catalog.get(name("Names")));
    const pending = [this.resolveDict(catalogNames?.get(DESTS))];
    const seen = new Set<PDFDict>();
    while (pending.length > 0) {
      const node = pending.pop();
      if (!node || seen.has(node)) continue;
      seen.add(node);
      const pairs = this.resolveItems(node.get(name("Names")));
      for (let index = 0; index + 1 < pairs.length; index += 2) {
        const key = this.resolve(pairs[index]);
        if (key instanceof PDFString || key instanceof PDFHexString) {
          const text = textKey(key);
          if (!found.has(text)) found.set(text, pairs[index + 1]);
        }
      }
      for (const kid of this.resolveItems(node.get(KIDS))) {
        pending.push(this.resolveDict(kid));
      }
    }
    this.nameTree = found;
    return found;
  }

  /** True for a jump inside this document whose target is not in the output. */
  private isDeadJump(object: Container, scope: Scope): boolean {
    if (!(object instanceof PDFDict)) return false;
    const action = this.resolve(object.get(S));
    if (action === GO_TO) return !this.copyDestination(object.get(D), scope);
    // Article threads are not copied, so only external ones still work.
    return action === THREAD && !object.has(F);
  }

  // --- Copying ----------------------------------------------------------------

  /** Copies one value, queueing the contents of containers for later. */
  private copy(value: PDFObject | undefined, scope: Scope): PDFObject | undefined {
    const object = this.resolve(value);
    // An unparsable object is raw source bytes: nothing about it can be checked.
    if (!object || object instanceof PDFInvalidObject) return undefined;
    if (!isContainer(object)) return object.clone();

    if (this.instances.has(object)) return this.pageRef(object, scope);
    const owners = this.annotationOwners.get(object);
    if (
      this.isForeign(object) ||
      (!owners && !this.fields.has(object) && this.isUnclaimed(object))
    ) {
      this.warn("reference-removed");
      return undefined;
    }
    if (this.isDeadJump(object, scope)) {
      this.warn("link-target-removed");
      if (!(object instanceof PDFDict && object.has(NEXT))) return undefined;
    }

    const home = this.homeScope(object, owners, scope);
    const existing = home.copies.get(object);
    if (existing) return existing;

    const copy = this.emptyCopy(object);
    let result: PDFObject = copy;
    if (value instanceof PDFRef) {
      const ref = this.target.context.nextRef();
      this.staged.push([ref, copy]);
      if (owners) {
        const copies = this.annotationCopies.get(object);
        if (copies) copies.push(ref);
        else this.annotationCopies.set(object, [ref]);
      }
      result = ref;
    }
    home.copies.set(object, result);
    this.queue.push({ original: object, copy, scope: home });
    return result;
  }

  /**
   * Page-bound objects are copied once per duplicate of their page; streams,
   * fonts and fields are copied once overall.
   */
  private homeScope(
    object: Container,
    owners: PDFPageLeaf[] | undefined,
    scope: Scope,
  ): Scope {
    if (owners) {
      return scope.node && owners.includes(scope.node)
        ? scope
        : (this.instances.get(owners[0])?.[0] ?? this.shared);
    }
    if (object instanceof PDFStream || this.fields.has(object)) return this.shared;
    if (object instanceof PDFDict) {
      const type = this.resolve(object.get(TYPE));
      if (type instanceof PDFName && PAGE_INDEPENDENT_TYPES.has(type)) {
        return this.shared;
      }
    }
    return scope;
  }

  private emptyCopy(object: Container): Container {
    const { context } = this.target;
    if (object instanceof PDFArray) return PDFArray.withContext(context);
    if (object instanceof PDFDict) return PDFDict.withContext(context);
    const stream = object.clone(context);
    stream.dict.keys().forEach((key) => stream.dict.delete(key));
    return stream;
  }

  private drain(): void {
    for (let task = this.queue.pop(); task; task = this.queue.pop()) {
      const { original, copy, scope } = task;
      if (original instanceof PDFArray) {
        for (const item of original.asArray()) {
          (copy as PDFArray).push(this.copy(item, scope) ?? PDFNull);
        }
      } else if (original instanceof PDFStream) {
        this.fillWithResources(original, original.dict, (copy as PDFStream).dict, scope);
      } else if (this.annotationOwners.has(original)) {
        this.fillAnnotation(original, copy as PDFDict, scope);
      } else if (this.isDeadJump(original, scope)) {
        // An action that does nothing keeps the rest of the chain running.
        const { context } = this.target;
        (copy as PDFDict).set(S, name("SetOCGState"));
        (copy as PDFDict).set(name("State"), PDFArray.withContext(context));
        this.copyEntry(NEXT, original, copy as PDFDict, scope);
      } else if (this.resolve(original.get(S)) === GO_TO) {
        this.fillDict(original, copy as PDFDict, scope, [D]);
        const destination = this.copyDestination(original.get(D), scope);
        if (destination) (copy as PDFDict).set(D, destination);
      } else if (this.resolve(original.get(S)) === THREAD) {
        this.fillDict(original, copy as PDFDict, scope, [D, BEAD]);
        for (const key of [D, BEAD]) {
          if (!isContainer(this.resolve(original.get(key)))) {
            this.copyEntry(key, original, copy as PDFDict, scope);
          }
        }
      } else if (this.resolve(original.get(SUBTYPE)) === TYPE_3) {
        this.fillWithResources(original, original, copy as PDFDict, scope);
      } else {
        // Kids of a field are restored at the end, once all widgets are known.
        const skip = this.fields.has(original) ? [KIDS] : [];
        this.fillDict(original, copy as PDFDict, scope, skip);
      }
    }
  }

  /**
   * Copies the entries of a resource dictionary that are in use. The copy is
   * always a new dictionary; the entries themselves are shared.
   */
  private copyResources(resources: PDFDict, used: UsedResources): PDFDict {
    const { context } = this.target;
    const copy = PDFDict.withContext(context);
    for (const [category, keys] of used.entries) {
      const original = this.resolveDict(resources.get(name(category)));
      if (!original) continue;
      const group = PDFDict.withContext(context);
      for (const key of keys) this.copyEntry(key, original, group, this.shared);
      copy.set(name(category), group);
    }
    this.copyEntry(PROC_SET, resources, copy, this.shared);
    if (!used.complete) this.warn("unused-resources-kept");
    const isKnown = (key: PDFName) => key === PROC_SET || RESOURCE_CATEGORIES.has(key);
    if (!resources.keys().every(isKnown)) this.warn("page-data-removed");
    return copy;
  }

  /** Normal, rollover and down appearances of the page's annotations. */
  private appearances(node: PDFPageLeaf): PDFStream[] {
    const streams: PDFStream[] = [];
    for (const item of this.resolveItems(node.get(ANNOTS))) {
      const states = this.resolveDict(this.resolveDict(item)?.get(name("AP")));
      for (const value of states?.values() ?? []) {
        const appearance = this.resolve(value);
        const candidates =
          appearance instanceof PDFDict ? appearance.values() : [appearance];
        for (const candidate of candidates) {
          const stream = this.resolve(candidate);
          if (stream instanceof PDFStream) streams.push(stream);
        }
      }
    }
    return streams;
  }

  private copyEntry(
    key: PDFName,
    original: PDFDict,
    copy: PDFDict,
    scope: Scope,
  ): void {
    const value = this.copy(original.get(key), scope);
    if (value) copy.set(key, value);
  }

  private fillDict(
    original: PDFDict,
    copy: PDFDict,
    scope: Scope,
    skip: readonly PDFName[] = [],
  ): void {
    const isAction = this.resolve(original.get(S)) instanceof PDFName;
    for (const [key, value] of original.entries()) {
      if (skip.includes(key)) continue;
      if (key === STRUCT_PARENT || key === STRUCT_PARENTS) {
        // Indexes into a tree that the output does not have.
        if (this.resolve(value) instanceof PDFNumber) continue;
      }
      if (key === STRUCTURE_DESTINATION && isAction) continue;
      if (key === PIECE_INFO && this.removesPages) {
        this.warn("page-data-removed");
        continue;
      }
      this.copyEntry(key, original, copy, scope);
    }
  }

  /** Fills a stream or Type 3 font, whose resources are its own. */
  private fillWithResources(
    owner: PDFStream | PDFDict,
    original: PDFDict,
    copy: PDFDict,
    scope: Scope,
  ): void {
    if (!this.removesPages) {
      this.fillDict(original, copy, scope);
      return;
    }
    this.fillDict(original, copy, scope, [RESOURCES]);
    const resources = this.resolveDict(original.get(RESOURCES));
    if (resources && this.resolve(original.get(SUBTYPE)) !== IMAGE) {
      copy.set(
        RESOURCES,
        this.copyResources(resources, this.usage.ofOwner(owner, resources)),
      );
    }
  }

  private fillAnnotation(original: PDFDict, copy: PDFDict, scope: Scope): void {
    if (this.resolve(original.get(SUBTYPE)) === WIDGET) this.warn("form-detached");
    this.fillDict(original, copy, scope, [P, DEST, KIDS]);
    if (original.has(P) && scope.ref) copy.set(P, scope.ref);
    if (original.has(DEST)) {
      const destination = this.copyDestination(original.get(DEST), scope);
      if (destination) copy.set(DEST, destination);
      else this.warn("link-target-removed");
    }
  }

  private copyPage(scope: Scope): PDFPageLeaf {
    const node = scope.node as PDFPageLeaf;
    const copy = node.clone(this.target.context);
    copy.keys().forEach((key) => copy.delete(key));
    this.staged.push([scope.ref as PDFRef, copy]);

    const entries = new Map(node.entries());
    for (const key of INHERITABLE_PAGE_KEYS) {
      const value = this.pageValue(node, key);
      if (value) entries.set(key, value);
    }
    for (const [key, value] of entries) {
      if (key === PARENT) continue;
      if (key === RESOURCES && this.removesPages) {
        const resources =
          this.resolveDict(value) ?? PDFDict.withContext(this.source.context);
        copy.set(RESOURCES, this.copyResources(
          resources,
          this.usage.ofPage(node, resources, this.appearances(node)),
        ));
      } else if (key === STRUCT_PARENTS) {
        this.warn("structure-removed");
      } else if (key === BEAD) {
        this.warn("article-thread-removed");
      } else if (key === ANNOTS || key === CONTENTS) {
        // A list of its own, so that editing one duplicate spares the others.
        const itemScope = key === ANNOTS ? scope : this.shared;
        const list = this.resolve(value);
        if (list instanceof PDFArray) {
          const items = PDFArray.withContext(this.target.context);
          for (const item of list.asArray()) {
            const itemCopy = this.copy(item, itemScope);
            if (itemCopy) items.push(itemCopy);
          }
          copy.set(key, items);
        } else if (key === CONTENTS) {
          const stream = this.copy(value, itemScope);
          if (stream) copy.set(key, stream);
        }
      } else if (
        PAGE_KEYS.has(key) ||
        (WHOLE_DOCUMENT_PAGE_KEYS.has(key) && !this.removesPages)
      ) {
        const valueCopy = this.copy(
          value,
          PAGE_BOUND_KEYS.has(key) ? scope : this.shared,
        );
        if (valueCopy) copy.set(key, valueCopy);
      } else {
        this.warn("page-data-removed");
      }
    }
    return copy;
  }

  /** The page's own value, or the one it inherits from the page tree. */
  private pageValue(node: PDFPageLeaf, key: PDFName): PDFObject | undefined {
    const seen = new Set<PDFDict>();
    let parent: PDFDict | undefined = node;
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      const value = parent.get(key);
      if (this.resolve(value)) return value;
      parent = this.resolveDict(parent.get(PARENT));
    }
    return undefined;
  }

  /** Lists only the copied children, so that sibling widgets stay behind. */
  private rebuildFieldKids(): void {
    const { context } = this.target;
    const staged = new Map<PDFObject, PDFObject>(this.staged);
    for (const field of this.fields) {
      const ref = this.shared.copies.get(field);
      const copy = ref && (staged.get(ref) ?? ref);
      if (!(copy instanceof PDFDict)) continue;
      const kids = PDFArray.withContext(context);
      const seen = new Set<PDFObject>();
      for (const item of this.resolveItems((field as PDFDict).get(KIDS))) {
        const kid = this.resolve(item);
        if (!kid || seen.has(kid)) continue;
        seen.add(kid);
        const kidField = this.fields.has(kid) && this.shared.copies.get(kid);
        if (kidField instanceof PDFRef) kids.push(kidField);
        this.annotationCopies.get(kid)?.forEach((widget) => kids.push(widget));
      }
      copy.set(KIDS, kids);
    }
  }
}

function textKey(value: PDFString | PDFHexString): string {
  return value.asBytes().join();
}

/**
 * Copies pages into `target` without anything that belongs to other pages.
 * Links between copied pages are kept; a link to a page that occurs more than
 * once leads to its own page if possible and otherwise to the first copy.
 *
 * The caller must add every returned page to `target`. Nothing is written to
 * `target` if the final check finds a page that was not selected.
 */
export async function copySelectedPages(
  source: PDFDocument,
  indices: readonly number[],
  target: PDFDocument,
): Promise<PageCopyResult> {
  await source.flush();
  return new SelectedPageCopier(source, indices, target).run();
}
