import {
  decodePDFRawStream,
  PDFDict,
  PDFDocument,
  PDFName,
  type PDFObject,
  PDFRawStream,
  PDFRef,
} from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { copySelectedPages } from "./pageCopy";

const n = (name: string) => PDFName.of(name);
const BOX = [0, 0, 100, 100];
const KEPT_WARNING = { code: "unused-resources-kept", pageIndex: 0 };

type Literal = Record<string, unknown>;

class Fixture {
  readonly refs: PDFRef[] = [];
  constructor(readonly doc: PDFDocument) {}

  add(literal: unknown): PDFRef {
    return this.doc.context.register(this.doc.context.obj(literal as never));
  }

  stream(content: string | Uint8Array, dict: Literal = {}): PDFRef {
    return this.doc.context.register(this.doc.context.stream(content, dict as never));
  }

  form(content: string, dict: Literal = {}): PDFRef {
    return this.stream(content, { Type: "XObject", Subtype: "Form", BBox: BOX, ...dict });
  }

  image(marker: string, dict: Literal = {}): PDFRef {
    return this.stream(marker, {
      Type: "XObject", Subtype: "Image", Width: 1, Height: 1, BitsPerComponent: 8,
      ColorSpace: "DeviceGray", ...dict,
    });
  }

  page(content: string | PDFRef | PDFRef[], resources?: PDFRef | Literal): void {
    const page = this.doc.addPage([100, 100]);
    page.node.set(n("Contents"), typeof content === "string"
      ? this.stream(content)
      : content instanceof PDFRef ? content : this.doc.context.obj(content));
    if (resources) page.node.set(n("Resources"), this.doc.context.obj(resources as never));
    else page.node.delete(n("Resources"));
    this.refs.push(page.ref);
  }
}

async function create(): Promise<Fixture> {
  return new Fixture(await PDFDocument.create());
}

function dump(doc: PDFDocument): string {
  // A loaded file still lists its object streams next to the objects read from them.
  const objects = doc.context.enumerateIndirectObjects().filter(
    ([, object]) => !(object instanceof PDFRawStream && object.dict.get(n("Type")) === n("ObjStm")),
  );
  return objects.map(([ref, object]) => {
    if (!(object instanceof PDFRawStream)) return `${ref} ${object}`;
    let body = object.contents;
    try {
      body = decodePDFRawStream(object).decode();
    } catch {
      // Undecodable on purpose in some tests; the raw bytes are searched.
    }
    return `${ref} ${object.dict} ${new TextDecoder("latin1").decode(body)}`;
  }).join("\n");
}

async function reload(doc: PDFDocument): Promise<PDFDocument> {
  return PDFDocument.load(await doc.save({ addDefaultPage: false }), { updateMetadata: false });
}

async function copy(fixture: Fixture, indices: number[]) {
  const source = await reload(fixture.doc);
  const before = dump(source);
  const target = await PDFDocument.create();
  const { pages, warnings } = await copySelectedPages(source, indices, target);
  pages.forEach((page) => target.addPage(page));
  expect(dump(source), "source is unchanged").toBe(before);
  const output = await reload(target);
  return { output, text: dump(output), warnings };
}

function resources(output: PDFDocument, page: number, category: string): string[] {
  const dict = output.getPage(page).node.Resources()?.lookupMaybe(n(category), PDFDict);
  return dict ? dict.keys().map((key) => key.asString()).sort() : [];
}

function count(text: string, marker: string): number {
  return text.split(marker).length - 1;
}

/** One resource of every kind, recognizable by `marker` in a stream. */
const KINDS: Record<string, (f: Fixture, marker: string) => unknown> = {
  XObject: (f, marker) => f.image(marker),
  Font: (f, marker) => f.add({
    Type: "Font", Subtype: "TrueType", BaseFont: "X",
    FontDescriptor: { Type: "FontDescriptor", FontFile2: f.stream(marker) },
  }),
  ExtGState: (f, marker) => f.add({
    Type: "ExtGState", SMask: { Type: "Mask", S: "Luminosity", G: f.form(`% ${marker}`) },
  }),
  ColorSpace: (f, marker) => ["ICCBased", f.stream(marker, { N: 3 })],
  Pattern: (f, marker) => f.stream(`% ${marker}`, {
    PatternType: 1, PaintType: 1, TilingType: 1, BBox: BOX, XStep: 9, YStep: 9, Resources: {},
  }),
  Shading: (f, marker) => f.add({
    ShadingType: 1, ColorSpace: "DeviceRGB",
    Function: f.stream(marker, { FunctionType: 4, Domain: [0, 1], Range: [0, 1] }),
  }),
  Properties: (f, marker) => f.add({ Type: "OCG", Name: n(marker) }),
};

function sharedResources(f: Fixture): PDFRef {
  const shared: Literal = { ProcSet: ["PDF", "Text"] };
  for (const [kind, make] of Object.entries(KINDS)) {
    shared[kind] = f.add({ Used: make(f, `USED-${kind}`), Gone: make(f, `GONE-${kind}`) });
  }
  return f.add(shared);
}

const OPERATORS: [string, string, string][] = [
  ["Do", "XObject", "q /Used Do Q"],
  ["Tf", "Font", "BT /Used 12 Tf (x) Tj ET"],
  ["gs", "ExtGState", "/Used gs"],
  ["cs", "ColorSpace", "/Used cs 1 0 0 sc"],
  ["CS", "ColorSpace", "/Used CS 1 0 0 SC"],
  ["scn", "Pattern", "/Pattern cs /Used scn 0 0 9 9 re f"],
  ["scn with components", "Pattern", "/Pattern cs 1 0 0 /Used scn 0 0 9 9 re f"],
  ["SCN", "Pattern", "/Pattern CS /Used SCN 0 0 9 9 re S"],
  ["sh", "Shading", "/Used sh"],
  ["BDC", "Properties", "/OC /Used BDC EMC"],
  ["DP", "Properties", "/Tag /Used DP"],
  ["an inline image's color space", "ColorSpace", "BI /W 1 /H 1 /BPC 8 /CS /Used ID abc EI Q"],
];

describe("unused resources of removed pages", () => {
  for (const [operator, kind, content] of OPERATORS) {
    it(`keeps only what ${operator} uses`, async () => {
      const f = await create();
      const shared = sharedResources(f);
      f.page(content, shared);
      f.page(Object.keys(KINDS).map(() => "/Gone Do").join(" "), shared);
      const { output, text, warnings } = await copy(f, [0]);
      expect(text).not.toContain("GONE-");
      expect(resources(output, 0, kind)).toEqual(["/Used"]);
      for (const other of Object.keys(KINDS)) {
        expect(text.includes(`USED-${other}`), other).toBe(other === kind);
      }
      expect(warnings).toEqual([]);
    });
  }

  it("prunes resources inherited from the page tree", async () => {
    const f = await create();
    f.doc.catalog.Pages().set(n("Resources"), sharedResources(f));
    f.page("/Used Do");
    f.page("/Gone Do");
    const { output, text } = await copy(f, [0]);
    expect(resources(output, 0, "XObject")).toEqual(["/Used"]);
    expect(text).not.toContain("GONE-");
  });

  it("prunes each page separately and embeds shared entries once", async () => {
    const f = await create();
    const shared = f.add({ XObject: {
      A: f.image("IMG-A"), B: f.image("IMG-B"), Logo: f.image("IMG-LOGO"), C: f.image("IMG-C"),
    } });
    f.page("/A Do /Logo Do", shared);
    f.page("/B Do /Logo Do", shared);
    f.page("/C Do", shared);
    const { output, text } = await copy(f, [1, 0, 1]);
    expect([0, 1, 2].map((page) => resources(output, page, "XObject")))
      .toEqual([["/B", "/Logo"], ["/A", "/Logo"], ["/B", "/Logo"]]);
    expect(["IMG-A", "IMG-B", "IMG-LOGO", "IMG-C"].map((m) => count(text, m))).toEqual([1, 1, 1, 0]);
  });

  it("keeps everything when no page is removed", async () => {
    const f = await create();
    const shared = sharedResources(f);
    f.page("/Used Do", shared);
    f.page("", shared);
    const { text } = await copy(f, [1, 0]);
    expect(count(text, "GONE-")).toBe(Object.keys(KINDS).length);
  });

  it("keeps color spaces that replace the device spaces", async () => {
    const f = await create();
    f.page("1 0 0 rg", { ColorSpace: { DefaultRGB: KINDS.ColorSpace(f, "DEFAULT"), Gone: KINDS.ColorSpace(f, "GONE") } });
    f.page("");
    const { text } = await copy(f, [0]);
    expect(text).toContain("DEFAULT");
    expect(text).not.toContain("GONE");
  });

  it("matches names whatever their # escapes", async () => {
    const f = await create();
    f.page("/#41b#2a Do /C#20d Do", { XObject: { "Ab*": f.image("ONE"), "C d": f.image("TWO"), Ab: f.image("GONE") } });
    f.page("");
    const { text } = await copy(f, [0]);
    expect(text).toMatch(/ONE[^]*TWO|TWO[^]*ONE/);
    expect(text).not.toContain("GONE");
  });

  it("does not reach the shared dictionary through another key", async () => {
    const f = await create();
    const shared = sharedResources(f);
    f.page("/Used Do", shared);
    f.page("/Gone Do", shared);
    f.doc.getPage(0).node.set(n("Annots"), f.doc.context.obj([
      { Type: "Annot", Subtype: "Text", Rect: BOX, DR: shared, X: { Resources: shared } },
    ] as never));
    expect((await copy(f, [0])).text).not.toContain("GONE-");
  });
});

describe("resources used through nested content", () => {
  it("follows forms that borrow the page's resources", async () => {
    const f = await create();
    const shared = f.add({ XObject: {
      Outer: f.form("/Inner Do"), Inner: f.form("/Img Do"), Img: f.image("KEEP"),
      Other: f.form("/Lost Do"), Lost: f.image("GONE"),
    } });
    f.page("/Outer Do", shared);
    f.page("/Other Do", shared);
    const { output, text } = await copy(f, [0]);
    expect(resources(output, 0, "XObject")).toEqual(["/Img", "/Inner", "/Outer"]);
    expect(text).not.toContain("GONE");
  });

  it("prunes a form's own copy of the shared dictionary", async () => {
    const f = await create();
    const shared = f.doc.context.nextRef();
    f.doc.context.assign(shared, f.doc.context.obj({ XObject: {
      Outer: f.form("/Img Do", { Resources: shared }), Img: f.image("KEEP"), Lost: f.image("GONE"),
    } }));
    f.page("/Outer Do", shared);
    f.page("/Lost Do", shared);
    const { output, text } = await copy(f, [0]);
    expect(resources(output, 0, "XObject")).toEqual(["/Img", "/Outer"]);
    expect(count(text, "KEEP")).toBe(1);
    expect(text).not.toContain("GONE");
  });

  it("looks up a form without resources in its caller and in the page", async () => {
    const f = await create();
    const inner = f.form("/A Do /B Do");
    const outer = f.form("/Inner Do", { Resources: { XObject: { Inner: inner, A: f.image("KEEP-A"), Z: f.image("GONE-Z") } } });
    f.page("/Outer Do", { XObject: { Outer: outer, B: f.image("KEEP-B"), Y: f.image("GONE-Y") } });
    f.page("");
    const { text } = await copy(f, [0]);
    expect(text).toContain("KEEP-A");
    expect(text).toContain("KEEP-B");
    expect(text).not.toContain("GONE");
  });

  it("follows tiling patterns, soft masks and fonts set by a graphics state", async () => {
    const f = await create();
    f.page("/Pattern cs /Pat scn /State gs", {
      Pattern: { Pat: f.stream("/InPattern Do", { PatternType: 1, PaintType: 1, TilingType: 1, BBox: BOX, XStep: 9, YStep: 9 }) },
      ExtGState: { State: { SMask: { S: "Alpha", G: f.form("/InMask Do") }, Font: [f.add({
        Type: "Font", Subtype: "Type3", FontBBox: BOX, CharProcs: { a: f.stream("9 0 d0 /InStateFont Do") },
      }), 9] } },
      XObject: { InPattern: f.image("KEEP-1"), InMask: f.image("KEEP-2"), InStateFont: f.image("KEEP-3"), Lost: f.image("GONE") },
    });
    f.page("");
    const { text } = await copy(f, [0]);
    for (const marker of ["KEEP-1", "KEEP-2", "KEEP-3"]) expect(text).toContain(marker);
    expect(text).not.toContain("GONE");
  });

  it("follows Type 3 glyphs with and without their own resources", async () => {
    const f = await create();
    const type3 = (glyph: string, extra: Literal = {}) => f.add({
      Type: "Font", Subtype: "Type3", FontBBox: BOX, FontMatrix: [1, 0, 0, 1, 0, 0],
      CharProcs: f.add({ a: f.stream(`9 0 d0 /${glyph} Do`) }), ...extra,
    });
    f.page("BT /Own 9 Tf (a) Tj /Borrow 9 Tf (a) Tj ET", {
      Font: {
        Own: type3("G1", { Resources: { XObject: { G1: f.image("KEEP-1"), Z: f.image("GONE-1") } } }),
        Borrow: type3("G2"), Lost: type3("G3"),
      },
      XObject: { G2: f.image("KEEP-2"), G3: f.image("GONE-2") },
    });
    f.page("");
    const { text } = await copy(f, [0]);
    expect(text).toContain("KEEP-1");
    expect(text).toContain("KEEP-2");
    expect(text).not.toContain("GONE");
  });

  it("keeps color spaces named by images, shadings and other color spaces", async () => {
    const f = await create();
    f.page("/Img Do /Sh sh", {
      XObject: { Img: f.image("i", { ColorSpace: "One" }) },
      Shading: { Sh: { ShadingType: 1, ColorSpace: "Two" } },
      ColorSpace: {
        One: ["Indexed", "Three", 0, f.stream("x")],
        Two: KINDS.ColorSpace(f, "KEEP-2"), Three: KINDS.ColorSpace(f, "KEEP-3"), Four: KINDS.ColorSpace(f, "GONE"),
      },
    });
    f.page("");
    const { output, text } = await copy(f, [0]);
    expect(resources(output, 0, "ColorSpace")).toEqual(["/One", "/Three", "/Two"]);
    expect(text).not.toContain("GONE");
  });

  it("resolves annotation appearances against their own resources", async () => {
    const f = await create();
    const shared = f.add({ XObject: { Img: f.image("KEEP"), Lost: f.image("GONE") } });
    f.page("", { XObject: { Img: f.image("GONE-PAGE") } });
    f.page("/Lost Do", shared);
    f.doc.getPage(0).node.set(n("Annots"), f.doc.context.obj([{
      Type: "Annot", Subtype: "Stamp", Rect: BOX,
      AP: { N: { On: f.form("/Img Do", { Resources: shared }) } },
    }] as never));
    const { text } = await copy(f, [0]);
    expect(count(text, "KEEP")).toBe(1);
    expect(text).not.toContain("GONE");
  });

  it("terminates on forms, fonts and color spaces that contain themselves", async () => {
    const f = await create();
    const { context } = f.doc;
    const a = context.nextRef();
    const b = f.form("/A Do /T 1 Tf", { Resources: { XObject: { A: a } } });
    const font = context.nextRef();
    context.assign(font, context.obj({ Type: "Font", Subtype: "Type3", CharProcs: { a: f.stream("/T 1 Tf /A Do") } }));
    context.assign(a, context.lookup(f.form("/A Do /B Do")) as PDFObject);
    f.page("/A Do /T 1 Tf /C cs", {
      XObject: { A: a, B: b, Lost: f.image("GONE") }, Font: { T: font },
      ColorSpace: { C: ["Indexed", "C", 0, f.stream("x")] },
    });
    f.page("");
    const { output, text } = await copy(f, [0]);
    expect(resources(output, 0, "XObject")).toEqual(["/A", "/B"]);
    expect(text).not.toContain("GONE");
  });

  it("follows a chain of forms deeper than the call stack", async () => {
    const f = await create();
    const xobjects: Record<string, PDFRef> = { End: f.image("KEEP"), Lost: f.image("GONE") };
    for (let index = 0; index < 20_000; index += 1) {
      xobjects[`F${index}`] = f.form(index ? `/F${index - 1} Do` : "/End Do");
    }
    f.page("/F19999 Do", { XObject: f.add(xobjects) });
    f.page("");
    const target = await PDFDocument.create();
    const { pages } = await copySelectedPages(f.doc, [0], target);
    const kept = pages[0].node.Resources()!.lookup(n("XObject"), PDFDict);
    expect(kept.keys()).toHaveLength(20_001);
    expect(kept.has(n("Lost"))).toBe(false);
  }, 30_000);
});

describe("tokenizing content", () => {
  const SAFE: Record<string, string | string[]> = {
    "names inside strings": "(/Gone Do \\) /Gone Do (nested /Gone Do)) Tj /Used Do",
    "names inside comments": "% /Gone Do\n/Used Do % /Gone Do",
    "names inside hex strings and dictionaries": "<2F47> Tj /P <</MCID 1 /X [/Gone]>> BDC EMC /Used Do",
    "operators without separating space": "q[1 2]0 d/Used Do(x)Tj Q",
    "a name split between streams": ["q /Us", "ed Do Q"],
    "a string split between streams": ["(/Gone Do ", "/Gone Do) Tj /Used Do"],
    "an operator split between streams": ["/Used D", "o"],
    "streams without space between their operators": ["q", "/Used Do", "Q"],
    "an unfiltered inline image that contains EI":
      "BI /W 14 /H 1 /BPC 8 /CS /G ID  EI /Gone Do Q EI /Used Do",
    "a filtered inline image that contains EI":
      "BI /W 9 /H 1 /F /Fl ID x EI \x01\xff /Gone Do\x80 EI\n/Used Do",
    "an ASCII inline image that contains EI":
      "BI /W 9 /H 1 /F [/A85 /Fl] ID ab EI /Gone Do EI ~>EI /Used Do",
    "an inline image right before non-ASCII text":
      "BI /W 1 /H 1 /F /Fl ID \x9c\x00 EI (\xe9\xff) Tj /Used Do",
    "an inline image with a stated length":
      "BI /W 9 /H 1 /F /Fl /L 13 ID  EI /Gone Do  EI /Used Do",
  };
  for (const [name, content] of Object.entries(SAFE)) {
    it(`handles ${name}`, async () => {
      const f = await create();
      const latin1 = (text: string) => f.stream(Uint8Array.from(text, (c) => c.charCodeAt(0)));
      f.page([content].flat().map(latin1), { XObject: { Used: f.image("KEEP"), Gone: f.image("LOST") } });
      f.page("");
      const { output, warnings } = await copy(f, [0]);
      expect(resources(output, 0, "XObject")).toEqual(["/Used"]);
      expect(warnings).toEqual([]);
    });
  }

  const UNSAFE: Record<string, [string, Literal?]> = {
    "an unsupported filter": ["/Used Do", { Filter: "JBIG2Decode" }],
    "corrupt compressed data": ["not deflate data", { Filter: "FlateDecode" }],
    "a predictor": ["2f5573656420446f>", { Filter: "ASCIIHexDecode", DecodeParms: { Predictor: 12 } }],
    "content in an external file": ["/Used Do", { F: "elsewhere" }],
    "an unknown operator": ["/Used Do frobnicate"],
    "an unterminated string": ["/Used Do (abc"],
    "an unterminated array": ["/Used Do [1 2"],
    "an unterminated inline image": ["/Used Do BI /W 1 /H 1 /F /Fl ID abc"],
    "a stray delimiter": ["/Used Do ) Tj"],
  };
  for (const [name, [content, dict]] of Object.entries(UNSAFE)) {
    it(`keeps the resources and warns for ${name}`, async () => {
      const f = await create();
      f.page(f.stream(content, dict), { XObject: { Used: f.image("KEEP"), Gone: f.image("MAYBE") } });
      f.page("");
      const { output, warnings } = await copy(f, [0]);
      expect(resources(output, 0, "XObject")).toEqual(["/Gone", "/Used"]);
      expect(warnings).toEqual([KEPT_WARNING]);
    });
  }

  it("limits the effect of an unreadable form to its own resources", async () => {
    const f = await create();
    const bad = f.form("frobnicate", { Resources: { XObject: { In: f.image("KEEP") } } });
    f.page("/Bad Do", { XObject: { Bad: bad, Gone: f.image("LOST") } });
    f.page("");
    const { text, warnings } = await copy(f, [0]);
    expect(text).toContain("KEEP");
    expect(text).not.toContain("LOST");
    expect(warnings).toEqual([KEPT_WARNING]);
  });

  it("does not warn about unreadable content when no page is removed", async () => {
    const f = await create();
    f.page("frobnicate", { XObject: { Used: f.image("KEEP") } });
    expect((await copy(f, [0])).warnings).toEqual([]);
  });
});
