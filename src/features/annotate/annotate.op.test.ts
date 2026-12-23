// @vitest-environment node
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFNumber, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { readDataOutput } from "../../pdf/jobData";
import type { PageRotation } from "../../pdf/types";
import type { InputFile } from "../../platform/job";
import { isBlue, isDark, isRed } from "../../test/images.node";
import { openOutput, runOperation } from "../../test/operation";
import type { LiteralObject } from "../../test/pdfObjects";
import { decodedPdf, inspectPdf, outputBytes, renderPage } from "../../test/pdfTools";
import { addLink, documentOf, fileOf, plainPages } from "../../test/richPdf";
import annotate from "./annotate.op";
import type { AnnotateInput, AnnotationReport, AnnotationShape, NewAnnotation } from "./operation";
import readAnnotations from "./read-annotations.op";

type Rgb = [number, number, number];
const run = async (file: InputFile, input: Partial<AnnotateInput>) =>
  (await runOperation(annotate, { file, added: [], changed: [], removed: [], author: "", outputName: "ghi-chu.pdf", ...input })).output;
const report = async (file: InputFile) => readDataOutput<AnnotationReport>((await runOperation(readAnnotations, { file })).output);
const outputFile = (output: Awaited<ReturnType<typeof run>>): InputFile => ({ id: "o", name: "o.pdf", blob: output.files[0].blob });
const quad = (x: number, y: number, width: number, height: number) =>
  [{ x, y }, { x: x + width, y }, { x, y: y + height }, { x: x + width, y: y + height }] as const;
const isYellow = ([r, g, b]: Rgb) => r > 230 && g > 200 && b < 60;

const highlight: AnnotationShape = { kind: "highlight", quads: [quad(40, 50, 100, 20), quad(40, 70, 60, 20)], color: [1, 0.9, 0], opacity: 1 };
const ink: AnnotationShape = { kind: "ink", strokes: [[{ x: 60, y: 150 }, { x: 100, y: 150 }, { x: 160, y: 150 }]], color: [0, 0, 1], thickness: 6, opacity: 1 };
const note: AnnotationShape = { kind: "note", at: { x: 180, y: 30 }, color: [1, 0, 0] };
const added = (shape: AnnotationShape, contents = ""): NewAnnotation => ({ pageIndex: 0, shape, contents });
const page = (rotation: PageRotation) => ({ media: [10, 20, 320, 420], crop: [30, 50, 280, 360], rotation }) as Parameters<typeof documentOf>[0][number];

/** A page with annotations as other programs write them. */
async function annotated(...dicts: LiteralObject[]) {
  const document = await documentOf(plainPages(1));
  const refs = dicts.map((dict) => document.context.register(document.context.obj({ Type: "Annot", Rect: [40, 300, 140, 320], F: 4, ...dict })));
  document.getPage(0).node.set(PDFName.of("Annots"), document.context.obj(refs));
  return { document, refs };
}
const QUAD_BOTTOM_FIRST = [40, 300, 140, 300, 140, 320, 40, 320];

describe("annotate", () => {
  it.each<PageRotation>([0, 90, 180, 270])("draws where the screen showed it and reads the same back on a cropped page turned by %i", async (rotation) => {
    const file = await fileOf(await documentOf([page(rotation)]));
    const output = await run(file, { added: [added(highlight, "Đoạn này"), added(ink), added(note, "Xem lại")], author: "Ánh" });
    const bytes = await outputBytes(output);
    await inspectPdf(bytes);
    const raster = await renderPage(bytes);
    const near = (bounds: ReturnType<typeof raster.boundsOf>, wanted: number[]) =>
      [bounds!.left, bounds!.top, bounds!.right, bounds!.bottom].forEach((value, index) => expect(Math.abs(value - wanted[index]), `${value} is not ${wanted[index]}`).toBeLessThanOrEqual(1.5));
    near(raster.boundsOf(isYellow), [40, 50, 140, 90]);
    near(raster.boundsOf(isBlue), [57, 147, 163, 153]);
    near(raster.boundsOf(isRed), [181, 31, 199, 48]);

    const { annotations } = await report(outputFile(output));
    expect(annotations.map(({ type, contents, author }) => [type, contents, author])).toEqual([
      ["Highlight", "Đoạn này", "Ánh"], ["Ink", "", "Ánh"], ["Text", "Xem lại", "Ánh"],
    ]);
    expect(annotations.every(({ hasLook }) => hasLook)).toBe(true);
    const close = (actual: unknown, wanted: unknown): void => {
      if (typeof wanted === "number") expect(actual).toBeCloseTo(wanted, 3);
      else if (typeof wanted === "object" && wanted) for (const key of Object.keys(wanted)) close((actual as LiteralObject)[key], (wanted as LiteralObject)[key]);
      else expect(actual).toEqual(wanted);
    };
    close(annotations.map(({ shape }) => shape), [highlight, ink, note]);
  });

  it("keeps text under a highlight as dark as it was", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    // The word P1 is at x 50, 60 points above the bottom of 400.
    const raster = await renderPage(await outputBytes(await run(file, { added: [added({ ...highlight, quads: [quad(45, 322, 40, 24)] })] })));
    expect(raster.boundsOf(isYellow)).not.toBeNull();
    expect(raster.boundsOf(isDark)).not.toBeNull();
  });

  it("puts lines under and through text", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    const bounds = async (kind: "underline" | "strikeout") =>
      (await renderPage(await outputBytes(await run(file, { added: [added({ kind, quads: [quad(40, 100, 100, 40)], color: [1, 0, 0], opacity: 1 })] })))).boundsOf(isRed)!;
    const [under, through] = [await bounds("underline"), await bounds("strikeout")];
    expect(under.top).toBeGreaterThan(130);
    expect(under.bottom).toBeLessThanOrEqual(140);
    expect(through.top).toBeGreaterThan(116);
    expect(through.bottom).toBeLessThan(128);
  });

  it("writes annotations that print, with their own drawing", async () => {
    const output = await run(await fileOf(await documentOf(plainPages(1))), { added: [added(highlight), added(note, "a")] });
    const document = await openOutput(output);
    const annotations = document.getPage(0).node.lookup(PDFName.of("Annots"), PDFArray);
    for (const index of [0, 1]) {
      const dict = annotations.lookup(index, PDFDict);
      expect(dict.lookup(PDFName.of("F"), PDFNumber).asNumber()).toBe([4, 28][index]);
      expect(dict.lookup(PDFName.of("AP"), PDFDict).has(PDFName.of("N"))).toBe(true);
      for (const key of ["M", "CreationDate", "NM", "C", "P"]) expect(dict.has(PDFName.of(key)), key).toBe(true);
      expect(dict.has(PDFName.of("T"))).toBe(false);
    }
  });

  it("refuses what it cannot write", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    const key = (promise: Promise<unknown>) => promise.then(() => "no error", (error) => error.info.message.key);
    expect(await key(run(file, {}))).toBe("annotate.error.nothing");
    expect(await key(run(file, { added: [added({ ...ink, strokes: [] } as AnnotationShape)] }))).toBe("annotate.error.shape");
    expect(await key(run(file, { added: [{ ...added(note), pageIndex: 4 }] }))).toBe("core.error.page-missing");
    expect(await key(run(file, { removed: ["0:5"] }))).toBe("annotate.error.shape");
  });

  it("warns that digital signatures in the file end", async () => {
    const document = await documentOf(plainPages(1));
    const field = document.context.obj({ FT: "Sig", V: document.context.obj({ Type: "Sig" }) });
    document.catalog.set(PDFName.of("AcroForm"), document.context.obj({ Fields: [document.context.register(field)] }));
    const file = await fileOf(document);
    expect((await run(file, { added: [added(note, "a")] })).warnings).toEqual([{ key: "annotate.warning.signature" }]);
    expect((await report(file)).isSigned).toBe(true);
  });
});

describe("annotations of the file", () => {
  it("are reported with what can be done with them", async () => {
    const { document } = await annotated(
      { Subtype: "Highlight", QuadPoints: QUAD_BOTTOM_FIRST, C: [1, 1, 0], CA: 0.5, Contents: PDFHexString.fromText("Chú ý"), T: PDFString.of("An") },
      { Subtype: "Square", C: [1, 0, 0], Contents: PDFString.of("Hình") },
      { Subtype: "FreeText", Contents: PDFString.of("Khung"), DA: PDFString.of("/Helv 12 Tf") },
      { Subtype: "Underline", QuadPoints: QUAD_BOTTOM_FIRST, C: [0, 0, 1], F: 4 + 128 },
      { Subtype: "Text", F: 2 },
      { Subtype: "Ink", InkList: [[1, 2, 3, 4]], C: [0, 0, 0, 1], Border: [0, 0, 3] },
    );
    addLink(document.getPage(0), document.getPage(0));
    const { annotations } = await report(await fileOf(document));
    expect(annotations.map(({ id, type, canComment, isLocked: locked, shape }) => [id, type, shape?.kind ?? null, canComment, locked])).toEqual([
      ["0:0", "Highlight", "highlight", true, false], ["0:1", "Square", null, true, false], ["0:2", "FreeText", null, false, false],
      ["0:3", "Underline", null, false, true], ["0:5", "Ink", "ink", true, false],
    ]);
    expect(annotations[0]).toMatchObject({
      contents: "Chú ý", author: "An", hasLook: false, canvasId: expect.stringMatching(/^\d+R$/), x: 40, y: 80, width: 100, height: 20,
      shape: { opacity: 0.5, quads: [quad(40, 80, 100, 20)] },
    });
    expect(annotations[4].shape).toMatchObject({ thickness: 3, color: [0, 0, 0] });
  });

  it("stay byte for byte when others change", async () => {
    const { document } = await annotated(
      { Subtype: "Polygon", Vertices: [1, 2, 3, 4, 5, 6], Contents: PDFString.of("Giu nguyen"), Custom: { Deep: [1, 2, 3] } },
      { Subtype: "Highlight", QuadPoints: QUAD_BOTTOM_FIRST, C: [1, 1, 0] },
    );
    const output = await run(await fileOf(document), { changed: [{ id: "0:1", shape: { ...highlight, color: [0, 0, 1] } }], added: [added(note, "x")] });
    const annotations = (await openOutput(output)).getPage(0).node.lookup(PDFName.of("Annots"), PDFArray);
    expect(annotations.size()).toBe(3);
    const text = annotations.lookup(0, PDFDict).toString();
    for (const part of ["/Vertices [ 1 2 3 4 5 6 ]", "(Giu nguyen)", "/Deep [ 1 2 3 ]"]) expect(text).toContain(part);
    expect((await renderPage(await outputBytes(output))).boundsOf(isBlue)).toMatchObject({ left: 40, top: 50 });
  });

  it("keep their look when only the comment changes", async () => {
    const { document } = await annotated({ Subtype: "Square", C: [1, 1, 0], RC: PDFString.of("<p>cu-ky</p>"), Contents: PDFString.of("cu-ky") });
    const { context } = document;
    const dict = context.lookup(document.getPage(0).node.lookup(PDFName.of("Annots"), PDFArray).get(0), PDFDict);
    const look = context.register(context.stream("1 0 0 rg 0 0 10 10 re f", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 10, 10] }));
    dict.set(PDFName.of("AP"), context.obj({ N: look }));
    const output = await run(await fileOf(document), { changed: [{ id: "0:0", contents: "Mới" }] });
    const bytes = await outputBytes(output);
    expect((await renderPage(bytes)).boundsOf(isRed)).not.toBeNull();
    expect((await report(outputFile(output))).annotations[0].contents).toBe("Mới");
    expect((await decodedPdf(bytes)).includes("cu-ky")).toBe(false);
  });

  it("are removed with their pop-up, their replies and their text", async () => {
    const { document, refs } = await annotated(
      { Subtype: "Text", Contents: PDFString.of("goc-bi-mat") },
      { Subtype: "Square", Contents: PDFString.of("o-lai") },
    );
    const { context } = document;
    const { node } = document.getPage(0);
    const reply = context.register(context.obj({ Type: "Annot", Subtype: "Text", Rect: [0, 0, 1, 1], IRT: refs[0], T: PDFString.of("Binh"), Contents: PDFString.of("tra-loi") }));
    node.addAnnot(reply);
    node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Text", Rect: [0, 0, 1, 1], IRT: reply, Contents: PDFString.of("dap-lai") })));
    node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Popup", Rect: [0, 0, 1, 1], Parent: refs[0] })));
    const file = await fileOf(document);
    const { annotations } = await report(file);
    expect(annotations).toHaveLength(2);
    expect(annotations[0].replies).toEqual([{ author: "Binh", contents: "tra-loi" }, { author: "", contents: "dap-lai" }]);
    const output = await run(file, { removed: ["0:0"] });
    const bytes = await outputBytes(output);
    await inspectPdf(bytes);
    const text = await decodedPdf(bytes);
    for (const gone of ["goc-bi-mat", "tra-loi", "dap-lai", "/Popup"]) expect(text.includes(gone), gone).toBe(false);
    expect(text.includes("o-lai")).toBe(true);
  });

  it("leave links and form fields to their own tools", async () => {
    const document = await documentOf(plainPages(1));
    addLink(document.getPage(0), document.getPage(0));
    const file = await fileOf(document);
    const refused = { info: { message: { key: "annotate.error.shape" } } };
    await expect(run(file, { removed: ["0:0"] })).rejects.toMatchObject(refused);
    await expect(run(file, { changed: [{ id: "0:0", contents: "x" }] })).rejects.toMatchObject(refused);
  });

  it("cannot be changed or removed when locked", async () => {
    const { document } = await annotated({ Subtype: "Highlight", QuadPoints: QUAD_BOTTOM_FIRST, C: [1, 1, 0], F: 4 + 128 });
    await expect(run(await fileOf(document), { removed: ["0:0"] })).rejects.toMatchObject({ info: { message: { key: "annotate.error.shape" } } });
  });
});
