// @vitest-environment node
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { readDataOutput } from "../../pdf/jobData";
import type { PageRotation } from "../../pdf/types";
import type { InputFile } from "../../platform/job";
import { isBlue, isInk, isRed, twoColorImage } from "../../test/images.node";
import { openOutput, runOperation } from "../../test/operation";
import { decodedPdf, inspectPdf, outputBytes, renderPage, wordsOf } from "../../test/pdfTools";
import { addLink, documentOf, fileOf, plainPages } from "../../test/richPdf";
import edit from "./edit.op";
import type { EditInput, EditMark, LinkReport } from "./operation";
import readLinks from "./read-links.op";

const NO_LINKS = { added: [], changed: [], removed: [] };
const run = async (file: InputFile, marks: readonly EditMark[], links: Partial<EditInput["links"]> = {}, images: InputFile[] = []) =>
  (await runOperation(edit, { file, images, marks, links: { ...NO_LINKS, ...links }, outputName: "sua.pdf" })).output;
const report = async (file: InputFile) => readDataOutput<LinkReport>((await runOperation(readLinks, { file })).output);
const outputFile = async (output: Awaited<ReturnType<typeof run>>): Promise<InputFile> => ({ id: "o", name: "o.pdf", blob: output.files[0].blob });
const isGreen = ([r, g, b]: [number, number, number]) => g > 120 && r < 80 && b < 80;

const text = {
  kind: "text", pageIndex: 0, x: 40, y: 30, width: 160, height: 54, lines: ["Trần Thị", "Ánh"], size: 20, color: [1, 0, 0], align: "left",
} as const satisfies EditMark;
const box = { kind: "rectangle", pageIndex: 0, x: 60, y: 80, width: 80, height: 40, line: [1, 0, 0], fill: null, thickness: 4, opacity: 1 } as const satisfies EditMark;
const PAGE = { media: [10, 20, 320, 420], crop: [30, 50, 280, 360] } as const;
const page = (rotation: PageRotation) => ({ media: [...PAGE.media], crop: [...PAGE.crop], rotation }) as Parameters<typeof documentOf>[0][number];

describe("edit", () => {
  it.each<PageRotation>([0, 90, 180, 270])("puts everything where the screen showed it on a cropped page turned by %i", async (rotation) => {
    const file = await fileOf(await documentOf([page(rotation)]));
    const bytes = await outputBytes(await run(file, [
      box,
      { kind: "image", pageIndex: 0, x: 150, y: 20, width: 60, height: 30, image: 0 },
      { kind: "ellipse", pageIndex: 0, x: 20, y: 150, width: 60, height: 40, line: null, fill: [0, 0.6, 0], thickness: 1, opacity: 1 },
    ], {}, [twoColorImage(60, 30)]));
    const raster = await renderPage(bytes);
    expect(raster.at(61, 100)).toSatisfy(isRed);
    expect(raster.at(138, 100)).toSatisfy(isRed);
    expect(raster.at(100, 81)).toSatisfy(isRed);
    expect(raster.at(100, 100)).toEqual([255, 255, 255]);
    expect(raster.at(155, 35)).toSatisfy(isRed);
    const blue = raster.boundsOf(isBlue)!;
    expect([blue.left, blue.top, blue.right, blue.bottom].map((value, index) => Math.abs(value - [180, 20, 210, 50][index]) <= 1)).toEqual([true, true, true, true]);
    const green = raster.boundsOf(isGreen)!;
    expect(green.left).toBeCloseTo(20, -0.5);
    expect(green.bottom).toBeCloseTo(190, -0.5);
  });

  it("writes lines of Vietnamese text that can be searched, aligned in their box", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    const find = async (align: "left" | "center" | "right") => {
      const bytes = await outputBytes(await run(file, [{ ...text, align }]));
      expect((await inspectPdf(bytes)).pages[0].normalize("NFC")).toContain("Trần Thị");
      return (await wordsOf(bytes)).find((word) => word.text.normalize("NFC") === "Ánh")!;
    };
    const [left, center, right] = [await find("left"), await find("center"), await find("right")];
    expect(left.left).toBeCloseTo(40, 0);
    expect((center.left + center.right) / 2).toBeCloseTo(120, 0);
    expect(right.right).toBeCloseTo(200, 0);
    expect(left.top).toBeGreaterThan(50);
    expect(left.bottom).toBeLessThan(90);
  });

  it("covers replaced text below everything that is added, and leaves it in the file", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    // The word P1 is at x 50, 60 points above the bottom of 400.
    const cover = { x: 45, y: 322, width: 30, height: 24, color: [1, 1, 1] } as const;
    const marks: EditMark[] = [
      { ...box, x: 44, y: 320, width: 10, height: 10, line: null, fill: [0, 0, 1] },
      { ...text, x: 100, y: 100, height: 27, lines: ["Mới"], cover },
    ];
    const bytes = await outputBytes(await run(file, marks));
    const raster = await renderPage(bytes);
    expect(raster.boundsOf((color) => isInk(color) && !isBlue(color) && !isRed(color) && color[0] < 100)).toBeNull();
    expect(raster.at(50, 326)).toSatisfy(isBlue);
    expect((await inspectPdf(bytes)).pages[0]).toContain("P1");
  });

  it("draws lines with round ends and arrows with a tip", async () => {
    const line = { kind: "line", pageIndex: 0, from: { x: 50, y: 100 }, to: { x: 150, y: 100 }, color: [1, 0, 0], thickness: 4, opacity: 1 } as const;
    const file = await fileOf(await documentOf(plainPages(1)));
    const plain = (await renderPage(await outputBytes(await run(file, [{ ...line, hasArrow: false }])))).boundsOf(isRed)!;
    const arrow = (await renderPage(await outputBytes(await run(file, [{ ...line, hasArrow: true }])))).boundsOf(isRed)!;
    expect(plain.bottom - plain.top).toBeLessThanOrEqual(5);
    expect(arrow.bottom - arrow.top).toBeGreaterThan(10);
    expect(arrow.right).toBeLessThanOrEqual(151);
    expect(plain.right).toBeGreaterThanOrEqual(150);
  });

  it("honours opacity", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    const raster = await renderPage(await outputBytes(await run(file, [{ ...box, line: null, fill: [1, 0, 0], opacity: 0.5 }])));
    expect(raster.at(100, 100)[0]).toBe(255);
    expect(raster.at(100, 100)[1]).toBeGreaterThan(120);
    expect(raster.at(100, 100)[1]).toBeLessThan(135);
  });

  it("keeps sizes in points on pages with a unit of their own", async () => {
    const document = await documentOf(plainPages(1));
    document.getPage(0).node.set(PDFName.of("UserUnit"), document.context.obj(2));
    const output = await run(await fileOf(document), [{ ...box, x: 100, y: 200, width: 200, height: 100, line: [1, 0, 0], thickness: 8 }]);
    const raster = await renderPage(await outputBytes(output));
    // Poppler renders such pages at 72 units per inch or at their real size, depending on its version.
    const scale = raster.width / 600;
    const red = raster.boundsOf(isRed)!;
    expect(red.left / scale).toBeCloseTo(100, -1);
    expect(red.bottom / scale).toBeCloseTo(300, -1);
  });

  it("names the characters that the font lacks", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    await expect(run(file, [{ ...text, lines: ["Xin 漢字"] }])).rejects.toMatchObject({
      info: { message: { key: "edit.error.characters", params: { characters: "漢 字" } } },
    });
  });

  it("refuses what it cannot place", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    const key = (promise: Promise<unknown>) => promise.then(() => "no error", (error) => error.info.message.key);
    const target = { kind: "url", url: "https://a.vn" } as const;
    expect(await key(run(file, []))).toBe("edit.error.nothing");
    expect(await key(run(file, [{ ...box, width: 0 }]))).toBe("edit.error.mark");
    expect(await key(run(file, [{ ...box, line: null }]))).toBe("edit.error.mark");
    expect(await key(run(file, [{ ...box, pageIndex: 3 }]))).toBe("core.error.page-missing");
    expect(await key(run(file, [], { added: [{ pageIndex: 0, x: 1, y: 1, width: 9, height: 9, target: { kind: "url", url: "javascript:alert(1)" } }] }))).toBe("edit.error.link");
    expect(await key(run(file, [], { added: [{ pageIndex: 0, x: 1, y: 1, width: 9, height: 9, target: { kind: "page", pageIndex: 8 } }] }))).toBe("core.error.page-missing");
    expect(await key(run(file, [], { changed: [{ id: "0:7", target }] }))).toBe("edit.error.link");
  });

  it("warns that digital signatures in the file end", async () => {
    const document = await documentOf(plainPages(1));
    const field = document.context.obj({ FT: "Sig", V: document.context.obj({ Type: "Sig" }) });
    document.catalog.set(PDFName.of("AcroForm"), document.context.obj({ Fields: [document.context.register(field)] }));
    const file = await fileOf(document);
    expect((await run(file, [box])).warnings).toEqual([{ key: "edit.warning.signature" }]);
    expect((await report(file)).isSigned).toBe(true);
  });
});

describe("links", () => {
  /** Page 1: a link to page 2, one to a named place, one to the web and one that runs a script. */
  async function linked(rotation: PageRotation = 0) {
    const document = await documentOf([page(rotation), {}, {}]);
    const { context, catalog } = document;
    const [first, second, third] = document.getPages();
    addLink(first, second, [50, 60, 110, 80]);
    catalog.set(PDFName.of("Names"), context.obj({ Dests: { Names: [PDFString.of("ba"), [third.ref, "Fit"]] } }));
    const add = (dict: object) => first.node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Link", Rect: [50, 100, 110, 120], ...dict })));
    add({ Dest: PDFString.of("ba") });
    add({ A: { S: "URI", URI: PDFString.of("https://cu.example/bi-mat") }, QuadPoints: [50, 120, 110, 120, 50, 100, 110, 100] });
    add({ A: { S: "JavaScript", JS: PDFString.of("app.alert(1)") } });
    return document;
  }

  it("reports where links are and what they open", async () => {
    const { links, isSigned } = await report(await fileOf(await linked()));
    expect(isSigned).toBe(false);
    expect(links.map(({ id, target }) => [id, target])).toEqual([
      ["0:0", { kind: "page", pageIndex: 1 }],
      ["0:1", { kind: "page", pageIndex: 2 }],
      ["0:2", { kind: "url", url: "https://cu.example/bi-mat" }],
      ["0:3", null],
    ]);
    // The visible part of the page starts at 30, 50 and is 360 high.
    expect(links[0]).toMatchObject({ x: 20, y: 330, width: 60, height: 20 });
  });

  it.each<PageRotation>([0, 90, 180, 270])("adds links that are read back at the same place on a page turned by %i", async (rotation) => {
    const file = await fileOf(await documentOf([page(rotation), {}]));
    const place = { pageIndex: 0, x: 30, y: 40, width: 90, height: 20 };
    const output = await run(file, [], {
      added: [
        { ...place, target: { kind: "url", url: "https://vidu.vn/tìm?q=(a)" } },
        { ...place, y: 80, target: { kind: "url", url: "mailto:ten@vidu.vn" } },
        { ...place, y: 120, target: { kind: "page", pageIndex: 0 } },
      ],
    });
    await inspectPdf(await outputBytes(output));
    const { links } = await report(await outputFile(output));
    expect(links.map(({ target }) => target)).toEqual([
      { kind: "url", url: "https://vidu.vn/t%C3%ACm?q=%28a%29" }, { kind: "url", url: "mailto:ten@vidu.vn" }, { kind: "page", pageIndex: 0 },
    ]);
    for (const [side, value] of Object.entries({ x: 30, y: 40, width: 90, height: 20 })) {
      expect(links[0][side as "x"]).toBeCloseTo(value, 3);
    }
  });

  it("changes a target or a place and leaves the rest alone", async () => {
    const output = await run(await fileOf(await linked()), [], {
      changed: [
        { id: "0:0", target: { kind: "url", url: "https://moi.example" } },
        { id: "0:2", box: { x: 5, y: 6, width: 70, height: 8 } },
      ],
    });
    const { links } = await report(await outputFile(output));
    expect(links[0]).toMatchObject({ x: 20, y: 330, target: { kind: "url", url: "https://moi.example" } });
    expect(links[2]).toMatchObject({ x: 5, y: 6, width: 70, height: 8, target: { kind: "url", url: "https://cu.example/bi-mat" } });
    expect(links[3]).toMatchObject({ target: null });
    const annotations = (await openOutput(output)).getPage(0).node.lookup(PDFName.of("Annots"), PDFArray);
    expect(annotations.lookup(2, PDFDict).has(PDFName.of("QuadPoints"))).toBe(false);
    expect((await decodedPdf(await outputBytes(output))).includes("app.alert")).toBe(true);
  });

  it("removes a link with its address, even if the outline for screen readers knows it", async () => {
    const document = await linked();
    const { context, catalog } = document;
    const annotations = document.getPage(0).node.lookup(PDFName.of("Annots"), PDFArray);
    catalog.set(PDFName.of("StructTreeRoot"), context.obj({ Type: "StructTreeRoot", K: { S: "Link", T: PDFHexString.fromText("x"), K: { Type: "OBJR", Obj: annotations.get(2) } } }));
    const output = await run(await fileOf(document), [], { removed: ["0:2"] });
    expect((await report(await outputFile(output))).links).toHaveLength(3);
    const bytes = await outputBytes(output);
    await inspectPdf(bytes);
    expect((await decodedPdf(bytes)).includes("bi-mat")).toBe(false);
  });
});
