import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  type PDFObject,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
} from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import merge from "../features/merge/merge.op";
import organize from "../features/organize/organize.op";
import splitFiles from "../features/split/split-files.op";
import { openOutput, runOperation } from "../test/operation";
import { assertNoOrphanPages, copySelectedPages } from "./pageCopy";

const n = (name: string) => PDFName.of(name);
/** Text that exists only on one page (1-based), in its content stream. */
const token = (page: number) => `SECRET-P${page}-END`;

interface Fixture {
  doc: PDFDocument;
  refs: PDFRef[];
  /** Registers a literal and returns its reference. */
  add(literal: unknown): PDFRef;
  /** Registers a stream holding `text`. */
  stream(text: string, dict?: Record<string, unknown>): PDFRef;
  /** Sets a key on a page (1-based). */
  set(page: number, key: string, value: unknown): void;
}

async function makeFixture(pageCount = 4): Promise<Fixture> {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const add = (literal: unknown) => context.register(context.obj(literal as never));
  const stream = (text: string, dict: Record<string, unknown> = {}) =>
    context.register(context.flateStream(text, dict as never));
  const font = add({ Type: "Font", Subtype: "Type1", BaseFont: "Helvetica" });
  const refs: PDFRef[] = [];
  for (let page = 1; page <= pageCount; page += 1) {
    const added = doc.addPage([200, 200]);
    added.node.set(n("Resources"), context.obj({ Font: { F1: font } }));
    added.node.set(
      n("Contents"),
      stream(`BT /F1 12 Tf 20 100 Td (${token(page)}) Tj ET`),
    );
    refs.push(added.ref);
  }
  const set = (page: number, key: string, value: unknown) =>
    doc.getPage(page - 1).node.set(n(key), context.obj(value as never));
  return { doc, refs, add, stream, set };
}

const RECT = [10, 10, 60, 30];
const link = (extra: Record<string, unknown>) => ({
  Type: "Annot", Subtype: "Link", Rect: RECT, ...extra,
});
const goTo = (ref: PDFRef, extra: Record<string, unknown> = {}) => ({
  S: "GoTo", D: [ref, "Fit"], ...extra,
});

/** Saves and reparses so that nothing in memory can hide a leak. */
async function reload(doc: PDFDocument): Promise<PDFDocument> {
  return PDFDocument.load(await doc.save({ addDefaultPage: false }), {
    updateMetadata: false,
  });
}

function dump(doc: PDFDocument): string {
  return doc.context
    .enumerateIndirectObjects()
    .map(([ref, object]) => {
      if (object instanceof PDFRawStream) {
        const body = new TextDecoder("latin1").decode(decodePDFRawStream(object).decode());
        return `${ref} ${object.dict} ${body}`;
      }
      return `${ref} ${object}`;
    })
    .join("\n");
}

function countPageObjects(doc: PDFDocument): number {
  return doc.context
    .enumerateIndirectObjects()
    .filter(([, object]) => object instanceof PDFDict && object.get(n("Type")) === n("Page"))
    .length;
}

async function copy(fixture: Fixture, pages: number[]) {
  const source = await reload(fixture.doc);
  const target = await PDFDocument.create();
  const result = await copySelectedPages(source, pages.map((page) => page - 1), target);
  result.pages.forEach((page) => target.addPage(page));
  const output = await reload(target);
  return { output, source, text: dump(output), warnings: result.warnings };
}

function expectOnly(output: PDFDocument, kept: number[], total = 4): void {
  const text = dump(output);
  expect(countPageObjects(output)).toBe(output.getPageCount());
  for (let page = 1; page <= total; page += 1) {
    expect(text.includes(token(page)), `token of page ${page}`).toBe(kept.includes(page));
  }
}

function annots(doc: PDFDocument, page: number): PDFDict[] {
  const list = doc.getPage(page - 1).node.Annots();
  return list ? list.asArray().map((_, index) => list.lookup(index, PDFDict)) : [];
}

/** 1-based output page number a link resolves to, if any. */
function linkTarget(doc: PDFDocument, annot: PDFDict): number | undefined {
  const dest =
    annot.lookup(n("Dest")) ?? annot.lookupMaybe(n("A"), PDFDict)?.lookup(n("D"));
  if (!(dest instanceof PDFArray)) return undefined;
  const index = doc.getPages().findIndex((page) => page.ref === dest.get(0));
  return index < 0 ? undefined : index + 1;
}

/** Every case makes page 1 lead to removed page 3 in a different way. */
const LEAKS: Record<string, (f: Fixture) => void> = {
  "link /Dest with a direct reference": (f) =>
    f.set(1, "Annots", [link({ Dest: [f.refs[2], "Fit"] })]),
  "indirect annotation array, annotation and destination": (f) =>
    f.set(1, "Annots", f.add([f.add(link({ Dest: f.add([f.refs[2], "Fit"]) }))])),
  "link /A GoTo": (f) => f.set(1, "Annots", [link({ A: goTo(f.refs[2]) })]),
  "GoTo with a destination dictionary": (f) =>
    f.set(1, "Annots", [link({ A: { S: "GoTo", D: { D: [f.refs[2], "Fit"] } } })]),
  "GoTo with a structure destination": (f) =>
    f.set(1, "Annots", [link({
      A: { S: "GoTo", D: [f.refs[0], "Fit"], SD: [f.add({ S: "P", Pg: f.refs[2] }), "Fit"] },
    })]),
  "chained /Next actions": (f) =>
    f.set(1, "Annots", [link({
      A: { S: "URI", URI: PDFString.of("https://example.test"), Next: f.add([
        goTo(f.refs[2]),
        goTo(f.refs[1], { Next: goTo(f.refs[2]) }),
      ]) },
    })]),
  "page /AA": (f) => f.set(1, "AA", { O: goTo(f.refs[2]), C: f.add(goTo(f.refs[2])) }),
  "annotation /AA": (f) => f.set(1, "Annots", [link({ AA: { U: goTo(f.refs[2]) } })]),
  "annotation /P": (f) => f.set(1, "Annots", [link({ P: f.refs[2] })]),
  "annotation /Popup, /Parent and /IRT": (f) => {
    const note = f.add({ Subtype: "Text", Rect: RECT, P: f.refs[2], Contents: PDFString.of(token(3)) });
    const popup = f.add({ Subtype: "Popup", Rect: RECT, P: f.refs[2], Parent: note });
    f.set(3, "Annots", [note, popup]);
    f.set(1, "Annots", [
      { Subtype: "Text", Rect: RECT, IRT: note, Popup: popup },
      { Subtype: "Popup", Rect: RECT, Parent: note },
    ]);
  },
  "article beads": (f) => {
    const thread = f.doc.context.nextRef();
    const first = f.doc.context.nextRef();
    const second = f.add({ T: thread, N: first, V: first, P: f.refs[2], R: RECT });
    f.doc.context.assign(first, f.doc.context.obj({ T: thread, N: second, V: second, P: f.refs[0], R: RECT }));
    f.doc.context.assign(thread, f.doc.context.obj({ F: first, I: { Title: PDFString.of(token(3)) } }));
    f.set(1, "B", [first]);
    f.set(3, "B", [second]);
    f.set(1, "Annots", [link({ A: { S: "Thread", D: thread, B: second } })]);
  },
  "structure tree references": (f) => {
    const root = f.add({ Type: "StructTreeRoot" });
    const element = f.add({
      Type: "StructElem", S: "P", P: root, Pg: f.refs[2], ActualText: PDFString.of(token(3)),
    });
    (f.doc.context.lookup(root) as PDFDict).set(n("K"), element);
    f.doc.catalog.set(n("StructTreeRoot"), root);
    f.set(1, "StructParents", 0);
    f.set(1, "Annots", [link({ StructParent: 1, OBJ: element, Root: root })]);
  },
  "separation info": (f) =>
    f.set(1, "SeparationInfo", { Pages: [f.refs[0], f.refs[2]], DeviceColorant: "Cyan" }),
  "page metadata": (f) =>
    f.set(1, "Metadata", f.stream("<x/>", { Type: "Metadata", Subtype: "XML", Page: f.refs[2] })),
  "page metadata shared with the removed page's content": (f) =>
    f.set(1, "Metadata", f.doc.getPage(2).node.get(n("Contents"))),
  "piece info pointing at the page": (f) =>
    f.set(1, "PieceInfo", { App: { Private: f.add({ Origin: f.refs[2] }) } }),
  "piece info pointing at the page's content": (f) =>
    f.set(1, "PieceInfo", { App: { Private: f.doc.getPage(2).node.get(n("Contents")) } }),
  "piece info with an embedded copy": (f) =>
    f.set(1, "PieceInfo", { App: { Private: f.stream(`native ${token(3)}`) } }),
  "document parts": (f) =>
    f.set(1, "DPart", f.add({ Start: f.refs[0], End: f.refs[2] })),
  "an unknown page key": (f) => f.set(1, "VENDOR_Next", f.add({ Go: [f.refs[2]] })),
  "an unknown annotation key": (f) =>
    f.set(1, "Annots", [link({ VENDOR: { Go: [f.refs[2]] } })]),
  "the page tree and catalog": (f) =>
    f.set(1, "Annots", [link({ X: f.doc.catalog.get(n("Pages")), Y: f.doc.context.trailerInfo.Root })]),
  "resources": (f) => {
    const form = f.stream("q Q", { Type: "XObject", Subtype: "Form", BBox: RECT, LastPage: f.refs[2] });
    f.set(1, "Resources", { XObject: { X1: form } });
    f.set(1, "Contents", f.stream(`/X1 Do % ${token(1)}`));
  },
  "actions that name annotations": (f) => {
    const field = f.add({ Subtype: "Widget", Rect: RECT, FT: "Tx", T: PDFString.of("x"), V: PDFString.of(token(3)), P: f.refs[2] });
    f.set(3, "Annots", [field]);
    f.set(1, "Annots", [
      link({ A: { S: "Hide", T: [field] } }),
      link({ A: { S: "SubmitForm", Fields: [field] } }),
    ]);
  },
};

function addNamedDestinations(f: Fixture): void {
  const { catalog, context } = f.doc;
  catalog.set(n("Dests"), context.obj({
    two: [f.refs[1], "Fit"], three: { D: [f.refs[2], "Fit"] },
  }));
  const leaf = f.add({
    Limits: [PDFString.of("three"), PDFString.of("two")],
    Names: [
      PDFString.of("three"), f.add([f.refs[2], "Fit"]),
      PDFString.of("two"), f.add({ D: [f.refs[1], "XYZ", 5, 6, null] }),
    ],
  });
  const root = f.add({ Kids: [leaf] });
  // A malformed tree that contains itself must not hang the lookup.
  (context.lookup(root, PDFDict).lookup(n("Kids")) as PDFArray).push(root);
  catalog.set(n("Names"), context.obj({ Dests: root }));
}

describe("copySelectedPages: removed pages", () => {
  for (const [name, arrange] of Object.entries(LEAKS)) {
    it(`does not leak through ${name}`, async () => {
      const fixture = await makeFixture();
      arrange(fixture);
      const { output } = await copy(fixture, [1, 2]);
      expect(output.getPageCount()).toBe(2);
      expectOnly(output, [1, 2]);
    });
  }

  it("does not leak widgets of a field that spans pages", async () => {
    const f = await makeFixture();
    const root = f.doc.context.nextRef();
    const field = f.doc.context.nextRef();
    const widget = (page: number) => f.add({
      Type: "Annot", Subtype: "Widget", Rect: RECT, Parent: field, P: f.refs[page - 1],
      AP: { N: f.stream(`appearance ${page === 3 ? token(3) : ""}`, { Subtype: "Form", BBox: RECT }) },
    });
    const kept = widget(1);
    const removed = widget(3);
    const sibling = f.add({ T: PDFString.of("other"), FT: "Tx", V: PDFString.of(token(3)), Parent: root });
    f.doc.context.assign(field, f.doc.context.obj({ FT: "Tx", T: PDFString.of("name"), Parent: root, Kids: [kept, removed] }));
    f.doc.context.assign(root, f.doc.context.obj({ T: PDFString.of("form"), Kids: [field, sibling] }));
    f.doc.catalog.set(n("AcroForm"), f.doc.context.obj({ Fields: [root] }));
    f.set(1, "Annots", [kept]);
    f.set(3, "Annots", [removed]);

    const { output, warnings } = await copy(f, [1]);
    expectOnly(output, [1]);
    const [copied] = annots(output, 1);
    const parent = copied.lookup(n("Parent"), PDFDict);
    expect(parent.lookup(n("T"), PDFString).asString()).toBe("name");
    expect(parent.lookup(n("Kids"), PDFArray).size()).toBe(1);
    expect(parent.lookup(n("Kids"), PDFArray).lookup(0)).toBe(copied);
    expect(parent.lookup(n("Parent"), PDFDict).lookup(n("Kids"), PDFArray).lookup(0)).toBe(parent);
    expect(warnings).toContainEqual({ code: "form-detached", pageIndex: 0 });
  });

  it("resolves named destinations and drops those to removed pages", async () => {
    const f = await makeFixture();
    addNamedDestinations(f);
    f.set(1, "Annots", [
      link({ Dest: "two" }),
      link({ Dest: PDFString.of("two") }),
      link({ A: { S: "GoTo", D: PDFString.of("two") } }),
      link({ Dest: "three" }),
      link({ A: { S: "GoTo", D: PDFString.of("three") } }),
      link({ Dest: PDFString.of("missing") }),
      link({ Dest: [1, "Fit"] }),
      link({ Dest: [2, "Fit"] }),
    ]);
    const { output, warnings } = await copy(f, [1, 2]);
    expectOnly(output, [1, 2]);
    expect(annots(output, 1).map((annot) => linkTarget(output, annot))).toEqual([
      2, 2, 2, undefined, undefined, undefined, 2, undefined,
    ]);
    const xyz = annots(output, 1)[1].lookup(n("Dest"), PDFArray);
    expect(xyz.lookup(2, PDFNumber).asNumber()).toBe(5);
    expect(warnings).toEqual([{ code: "link-target-removed", pageIndex: 0 }]);
  });

  it("leaves no reference to an object that is not in the file", async () => {
    const f = await makeFixture();
    Object.values(LEAKS).forEach((arrange) => arrange(f));
    const { output } = await copy(f, [1]);
    const known = new Set(output.context.enumerateIndirectObjects().map(([ref]) => ref));
    const visit = (object: PDFObject): void => {
      if (object instanceof PDFRef) expect(known.has(object), String(object)).toBe(true);
      else if (object instanceof PDFArray) object.asArray().forEach(visit);
      else if (object instanceof PDFDict) object.values().forEach(visit);
      else if (object instanceof PDFStream) object.dict.values().forEach(visit);
    };
    output.context.enumerateIndirectObjects().forEach(([, object]) => visit(object));
  });
});

describe("copySelectedPages: kept content", () => {
  it("remaps links between kept pages after reordering and keeps URI links", async () => {
    const f = await makeFixture();
    f.set(1, "Annots", [
      link({ Dest: [f.refs[1], "Fit"] }),
      link({ A: goTo(f.refs[3]) }),
      link({ A: { S: "URI", URI: PDFString.of("https://example.test/a") } }),
    ]);
    const { output, warnings } = await copy(f, [4, 2, 1]);
    const [toTwo, toFour, uri] = annots(output, 3);
    expect(linkTarget(output, toTwo)).toBe(2);
    expect(linkTarget(output, toFour)).toBe(1);
    expect(uri.lookup(n("A"), PDFDict).lookup(n("URI"), PDFString).asString())
      .toBe("https://example.test/a");
    expect(warnings).toEqual([]);
  });

  it("gives every duplicate its own annotations, self links and boxes", async () => {
    const f = await makeFixture();
    f.set(1, "Annots", f.add([
      f.add(link({ P: f.refs[0], A: f.add(goTo(f.refs[0])) })),
      f.add(link({ P: f.refs[0], Dest: [f.refs[1], "Fit"] })),
    ]));
    const { output } = await copy(f, [1, 2, 1, 2]);
    expect(countPageObjects(output)).toBe(4);
    for (const page of [1, 3]) {
      const [self, other] = annots(output, page);
      expect(linkTarget(output, self)).toBe(page);
      expect(linkTarget(output, other)).toBe(2);
      expect(self.get(n("P"))).toBe(output.getPage(page - 1).ref);
    }
    expect(annots(output, 1)[0]).not.toBe(annots(output, 3)[0]);
  });

  it("shares fonts, images and content between copies and pages", async () => {
    const f = await makeFixture();
    const image = f.stream("IMAGE-DATA", { Type: "XObject", Subtype: "Image", Width: 1, Height: 1 });
    [1, 2, 3].forEach((page) => {
      f.set(page, "Resources", f.add({ XObject: { Im: image } }));
      f.set(page, "Contents", f.stream(`/Im Do % ${token(page)}`));
    });
    const { text } = await copy(f, [1, 1, 2, 3]);
    expect(text.split("IMAGE-DATA")).toHaveLength(2);
    expect(text.split(token(1))).toHaveLength(2);
  });

  it("does not let an edit of one duplicate change the other", async () => {
    const f = await makeFixture();
    f.set(1, "Contents", f.add([f.doc.getPage(0).node.get(n("Contents"))]));
    const source = await reload(f.doc);
    const target = await PDFDocument.create();
    const { pages } = await copySelectedPages(source, [0, 0], target);
    pages.forEach((page) => target.addPage(page));
    const before = String(pages[1].node.get(n("Contents")));
    pages[0].drawRectangle({ width: 5, height: 5 });
    expect(String(pages[1].node.get(n("Contents")))).toBe(before);
  });

  it("keeps a reply and its popup when both are on kept pages", async () => {
    const f = await makeFixture();
    const note = f.add({ Subtype: "Text", Rect: RECT, Contents: PDFString.of("note") });
    const popup = f.add({ Subtype: "Popup", Rect: RECT, Parent: note });
    (f.doc.context.lookup(note) as PDFDict).set(n("Popup"), popup);
    f.set(1, "Annots", [note, popup, f.add({ Subtype: "Text", Rect: RECT, IRT: note })]);
    const { output } = await copy(f, [1]);
    const [copiedNote, copiedPopup, reply] = annots(output, 1);
    expect(copiedNote.lookup(n("Popup"))).toBe(copiedPopup);
    expect(copiedPopup.lookup(n("Parent"))).toBe(copiedNote);
    expect(reply.lookup(n("IRT"))).toBe(copiedNote);
  });

  it("keeps later actions when an earlier one in the chain is dropped", async () => {
    const f = await makeFixture();
    f.set(1, "Annots", [link({
      A: goTo(f.refs[2], { Next: { S: "URI", URI: PDFString.of("https://example.test/next") } }),
    })]);
    const { output, text } = await copy(f, [1]);
    expectOnly(output, [1]);
    expect(text).toContain("https://example.test/next");
  });

  it("copies inherited page attributes", async () => {
    const f = await makeFixture();
    const tree = f.doc.catalog.Pages();
    tree.set(n("MediaBox"), f.doc.context.obj([0, 0, 321, 123]));
    tree.set(n("Rotate"), PDFNumber.of(90));
    f.doc.getPage(0).node.delete(n("MediaBox"));
    const { output } = await copy(f, [1]);
    expect(output.getPage(0).getSize()).toEqual({ width: 321, height: 123 });
    expect(output.getPage(0).getRotation().angle).toBe(90);
  });

  it("keeps piece info when no page is removed", async () => {
    const f = await makeFixture(2);
    f.set(1, "PieceInfo", { App: { Private: f.stream("NATIVE") } });
    expect((await copy(f, [2, 1])).text).toContain("NATIVE");
  });

  it("leaves the source document unchanged and reusable", async () => {
    const f = await makeFixture();
    Object.values(LEAKS).forEach((arrange) => arrange(f));
    const source = await reload(f.doc);
    const before = dump(source);
    for (const indices of [[0], [2, 0], [0, 0]]) {
      const target = await PDFDocument.create();
      const { pages } = await copySelectedPages(source, indices, target);
      pages.forEach((page) => target.addPage(page));
      expectOnly(await reload(target), indices.map((index) => index + 1));
    }
    expect(dump(source)).toBe(before);
  });
});

describe("copySelectedPages: hostile and large input", () => {
  it("handles reference cycles", async () => {
    const f = await makeFixture();
    const a = f.doc.context.nextRef();
    const b = f.add({ S: "URI", URI: PDFString.of("x:"), Next: a });
    f.doc.context.assign(a, f.doc.context.obj({ S: "GoTo", D: [f.refs[2], "Fit"], Next: b }));
    const field = f.doc.context.nextRef();
    f.doc.context.assign(field, f.doc.context.obj({ T: PDFString.of("loop"), Parent: field, Kids: [field] }));
    f.set(1, "Annots", [link({ A: a }), { Subtype: "Widget", Rect: RECT, Parent: field }]);
    expectOnly((await copy(f, [1])).output, [1]);
  });

  it("handles a chain far deeper than the call stack", async () => {
    const f = await makeFixture();
    let next = f.add(goTo(f.refs[2]));
    for (let depth = 0; depth < 50_000; depth += 1) next = f.add({ S: "Named", N: "NextPage", Next: next });
    f.set(1, "Annots", [link({ A: next })]);
    const target = await PDFDocument.create();
    const { pages } = await copySelectedPages(f.doc, [0], target);
    pages.forEach((page) => target.addPage(page));
    expect(countPageObjects(target)).toBe(1);
    expect(target.context.enumerateIndirectObjects().length).toBeGreaterThan(50_000);
  }, 30_000);

  it("rejects an index outside the document", async () => {
    const f = await makeFixture();
    await expect(copySelectedPages(f.doc, [4], await PDFDocument.create()))
      .rejects.toMatchObject({ code: "invalid-input" });
  });

  it("copies 300 cross-linked pages quickly", async () => {
    const f = await makeFixture(300);
    for (let page = 1; page <= 300; page += 1) {
      f.set(page, "Annots", f.refs.map((ref) => link({ Dest: [ref, "Fit"] })).slice(0, 100));
    }
    const source = await reload(f.doc);
    const target = await PDFDocument.create();
    const started = performance.now();
    const { pages } = await copySelectedPages(
      source, Array.from({ length: 299 }, (_, index) => index + 1), target,
    );
    expect(performance.now() - started).toBeLessThan(5_000);
    pages.forEach((page) => target.addPage(page));
    expect(countPageObjects(target)).toBe(299);
  }, 60_000);
});

describe("assertNoOrphanPages", () => {
  it("accepts a clean document and rejects one with a hidden page", async () => {
    const f = await makeFixture();
    expect(() => assertNoOrphanPages(f.doc)).not.toThrow();
    f.add({ Type: "Page", MediaBox: [0, 0, 1, 1] });
    expect(() => assertNoOrphanPages(f.doc)).toThrow(
      expect.objectContaining({ code: "processing-failed" }),
    );
  });

  it("finds a page nested directly inside another object", async () => {
    const f = await makeFixture();
    f.add({ Hidden: [{ Type: "Page" }] });
    expect(() => assertNoOrphanPages(f.doc)).toThrow(
      expect.objectContaining({ code: "processing-failed" }),
    );
  });
});

describe("tools that copy pages", () => {
  async function input(f: Fixture, id = "in") {
    const bytes = await f.doc.save();
    return { id, name: `${id}.pdf`, blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }) };
  }

  it("split does not leak a linked page", async () => {
    const f = await makeFixture();
    f.set(1, "Annots", [link({ Dest: [f.refs[2], "Fit"] })]);
    const { output } = await runOperation(splitFiles, {
      file: await input(f), method: { kind: "ranges", ranges: [{ start: 1, end: 1 }] },
    });
    expectOnly(await openOutput(output), [1]);
  });

  it("organize does not leak a deleted page", async () => {
    const f = await makeFixture();
    f.set(1, "Annots", [link({ Dest: [f.refs[2], "Fit"] })]);
    const { output } = await runOperation(organize, {
      file: await input(f),
      pages: [3, 1, 0].map((pageIndex) => ({ pageIndex, rotation: 0 as const })),
      outputName: "o.pdf",
    });
    expectOnly(await openOutput(output), [1, 2, 4]);
  });

  it("merge of a file with itself keeps each copy's links inside that copy", async () => {
    const f = await makeFixture();
    f.set(1, "Annots", [link({ Dest: [f.refs[2], "Fit"] })]);
    const { output: job } = await runOperation(merge, {
      files: [await input(f, "a"), await input(f, "b")], outputName: "m.pdf",
    });
    const output = await openOutput(job);
    expect(output.getPageCount()).toBe(8);
    expect(countPageObjects(output)).toBe(8);
    expect(linkTarget(output, annots(output, 1)[0])).toBe(3);
    expect(linkTarget(output, annots(output, 5)[0])).toBe(7);
  });
});
