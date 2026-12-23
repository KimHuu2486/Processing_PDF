// @vitest-environment node
import "../../test/canvas";

import { degrees, PDFDocument, rgb } from "@cantoo/pdf-lib";
import { strFromU8, unzipSync } from "fflate";
// @ts-expect-error The package has no types.
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { decodeImage, pixel } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import type { PdfToPowerPointInput } from "./operation";
import pdfToPowerPoint from "./pdf-to-powerpoint.op";

const EMU = 12_700;

async function convert(sizes: [number, number, rotation?: number][], options: Partial<PdfToPowerPointInput> = {}) {
  const document = await PDFDocument.create();
  document.setTitle("Báo cáo <quý> & năm");
  for (const [width, height, rotation = 0] of sizes) {
    const page = document.addPage([width, height]);
    page.setRotation(degrees(rotation));
    page.drawRectangle({ x: 0, y: 0, width: width / 2, height, color: rgb(1, 0, 0) });
  }
  const file = inputFile(await document.save(), "Bài giảng.pdf");
  const { output } = await runOperation(pdfToPowerPoint, { file, ...options });
  const parts = unzipSync(new Uint8Array(await output.files[0].blob.arrayBuffer()));
  const { DOMParser } = new JSDOM().window as typeof globalThis;
  const xml = (path: string) => {
    const parsed = new DOMParser().parseFromString(strFromU8(parts[path]), "application/xml");
    expect(parsed.querySelector("parsererror"), path).toBeNull();
    return parsed;
  };
  return { output, parts, xml };
}

/** Follows a relationship file the way an office program does. */
function targets(xml: Document, base: string): string[] {
  return [...xml.getElementsByTagName("Relationship")].map((item) =>
    new URL(item.getAttribute("Target")!, `file:///${base}`).pathname.slice(1));
}

describe("pdf-to-powerpoint operation", () => {
  it("writes a package in which every part is well-formed, typed and reachable", async () => {
    const { output, parts, xml } = await convert([[720, 540], [720, 540]]);
    expect(output.files[0]).toMatchObject({
      name: "Bài giảng.pptx",
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    });
    const names = Object.keys(parts);
    expect(names[0]).toBe("[Content_Types].xml");
    const types = xml("[Content_Types].xml");
    const overrides = [...types.getElementsByTagName("Override")].map((item) => item.getAttribute("PartName")!.slice(1));
    const defaults = [...types.getElementsByTagName("Default")].map((item) => item.getAttribute("Extension")!);
    for (const path of names.slice(1)) {
      expect(overrides.includes(path) || defaults.includes(path.split(".").pop()!), path).toBe(true);
    }
    for (const path of overrides) expect(names).toContain(path);

    const reached = new Set<string>();
    const visit = (relationships: string, base: string) => {
      for (const target of targets(xml(relationships), base)) {
        expect(names, relationships).toContain(target);
        if (reached.has(target)) continue;
        reached.add(target);
        const slash = target.lastIndexOf("/");
        const nested = `${target.slice(0, slash)}/_rels/${target.slice(slash + 1)}.rels`;
        if (names.includes(nested)) visit(nested, target);
      }
    };
    visit("_rels/.rels", "");
    expect(names.filter((path) => !path.endsWith(".rels") && path !== "[Content_Types].xml" && !reached.has(path))).toEqual([]);
    for (const path of names.filter((name) => name.endsWith(".xml"))) xml(path);
  });

  it("gives the slide the displayed size of the page and fills it with the page", async () => {
    const { parts, xml } = await convert([[400, 300, 90]]);
    const size = xml("ppt/presentation.xml").getElementsByTagName("p:sldSz")[0];
    expect([size.getAttribute("cx"), size.getAttribute("cy")]).toEqual([`${300 * EMU}`, `${400 * EMU}`]);
    const slide = xml("ppt/slides/slide1.xml");
    const extent = slide.getElementsByTagName("p:pic")[0].getElementsByTagName("a:ext")[0];
    expect([extent.getAttribute("cx"), extent.getAttribute("cy")]).toEqual([`${300 * EMU}`, `${400 * EMU}`]);
    const image = await decodeImage(parts["ppt/media/image1.png"]);
    expect(image.width / image.height).toBeCloseTo(0.75, 2);
    // Turned clockwise, the red left half is on top.
    expect(pixel(image, image.width / 2, 5)).toEqual([255, 0, 0]);
    expect(pixel(image, image.width / 2, image.height - 5)).toEqual([255, 255, 255]);
  });

  it("centres pages of other sizes on the slide of the first page, and says so", async () => {
    const { output, xml } = await convert([[720, 540], [270, 540], [1440, 540]]);
    const frame = (slide: number) => {
      const picture = xml(`ppt/slides/slide${slide}.xml`).getElementsByTagName("p:pic")[0];
      const [offset, extent] = ["a:off", "a:ext"].map((tag) => picture.getElementsByTagName(tag)[0]);
      return [offset.getAttribute("x"), offset.getAttribute("y"), extent.getAttribute("cx"), extent.getAttribute("cy")].map((value) => Number(value) / EMU);
    };
    expect(frame(2)).toEqual([225, 0, 270, 540]);
    expect(frame(3)).toEqual([0, 135, 720, 270]);
    expect(output.warnings).toEqual([{ key: "pdf-to-powerpoint.mixed-sizes", params: { pages: "2–3" } }]);
  });

  it("keeps the slide within the sizes PowerPoint accepts", async () => {
    const { xml } = await convert([[36, 18]]);
    const size = xml("ppt/presentation.xml").getElementsByTagName("p:sldSz")[0];
    expect([size.getAttribute("cx"), size.getAttribute("cy")]).toEqual(["1828800", "914400"]);
  });

  it("uses selected pages in their order and describes each picture", async () => {
    const { parts, xml } = await convert([[720, 540], [720, 540], [720, 540]], { pages: [2, 0] });
    expect(Object.keys(parts).filter((name) => /slides\/slide\d+\.xml$/.test(name))).toHaveLength(2);
    expect(xml("ppt/slides/slide1.xml").getElementsByTagName("p:cNvPr")[1].getAttribute("descr")).toBe("3");
  });

  it("rejects an unusable resolution", async () => {
    await expect(convert([[100, 100]], { dpi: 5 })).rejects.toMatchObject({ code: "invalid-input" });
  });
});
