import type { PDFPageProxy } from "pdfjs-dist";
import { describe, expect, it } from "vitest";

import { boundsOf, caretAt, findInLines, lineAt, quadOf, quadsBetween, readPageLines, wordAt } from "./pageLines";

const run = (str: string, x: number, y: number, options: { size?: number; angle?: number; dir?: string } = {}) => {
  const { size = 10, angle = 0, dir = "ltr" } = options;
  const [cos, sin] = [Math.cos(angle) * size, Math.sin(angle) * size];
  return { str, dir, width: str.length * 5, height: size, transform: [cos, sin, -sin, cos, x, y], fontName: "f", hasEOL: false };
};
/** A page of 300 x 400 points; PDF counts from the bottom, the screen from the top. */
const pageOf = (items: object[], transform = [1, 0, 0, -1, 0, 400]) =>
  ({
    getViewport: () => ({ width: 300, height: 400, transform }),
    getTextContent: async () => ({ items, styles: {} }),
  }) as unknown as PDFPageProxy;
const linesOf = (...items: object[]) => readPageLines(pageOf(items), (text) => text.length);

describe("readPageLines", () => {
  it("joins the pieces of a line and keeps columns apart", async () => {
    const lines = await linesOf(run("Xin", 20, 300), run("chào", 38, 300), run("Cột hai", 200, 300), run("Dòng sau", 20, 280));
    expect(lines.map(({ text }) => text)).toEqual(["Xin chào", "Cột hai", "Dòng sau"]);
    expect(lines[0]).toMatchObject({ origin: { x: 20, y: 100 }, direction: { x: 1, y: 0 }, size: 10 });
  });

  it("knows where turned text runs", async () => {
    const [line] = await linesOf(run("Dọc", 50, 100, { angle: Math.PI / 2 }));
    expect(line.direction.y).toBeCloseTo(-1);
    const box = boundsOf(quadOf(line));
    expect(box.y).toBeCloseTo(285);
    expect(box.height).toBeCloseTo(15);
    expect(box.x).toBeCloseTo(40.5);
  });

  it("leaves out blank text and text off the page", async () => {
    expect(await linesOf(run("   ", 20, 300), run("Ngoài", 900, 300))).toEqual([]);
  });

  it("scales with the unit of the page", async () => {
    const [line] = await readPageLines(pageOf([run("Hai", 20, 100)], [2, 0, 0, -2, 0, 400]), (text) => text.length);
    expect(line.size).toBeCloseTo(20);
    expect(boundsOf(quadOf(line)).width).toBeCloseTo(30);
  });
});

describe("choosing text", () => {
  const read = () => linesOf(run("Một hai ba", 20, 300), run("Bốn năm", 20, 280));

  it("finds the closest line", async () => {
    const lines = await read();
    expect(lineAt(lines, { x: 25, y: 98 })).toBe(0);
    expect(lineAt(lines, { x: 25, y: 118 })).toBe(1);
    expect(lineAt(lines, { x: 250, y: 350 }, 20)).toBeNull();
  });

  it("marks from one place to another, in either order and across lines", async () => {
    const lines = await read();
    const [a, b] = [caretAt(lines, { x: 41, y: 98 })!, caretAt(lines, { x: 34, y: 118 })!];
    expect(a).toEqual({ line: 0, letter: 4 });
    expect(b).toEqual({ line: 1, letter: 3 });
    const quads = quadsBetween(lines, a, b);
    expect(quads.map((quad) => [boundsOf(quad).x, boundsOf(quad).width])).toEqual([[40, 30], [20, 15]]);
    expect(quadsBetween(lines, b, a)).toEqual(quads);
    expect(quadsBetween(lines, a, a)).toEqual([]);
  });

  it("marks the word at a point", async () => {
    const lines = await read();
    expect(boundsOf(wordAt(lines, { x: 47, y: 98 }, 10)!)).toMatchObject({ x: 40, width: 15 });
    expect(wordAt(lines, { x: 200, y: 98 }, 10)).toBeNull();
  });

  it("goes through text from right to left the other way round", async () => {
    const lines = await linesOf(run("אבגד", 20, 300, { dir: "rtl" }));
    const [start, end] = [caretAt(lines, { x: 39, y: 98 })!, caretAt(lines, { x: 31, y: 98 })!];
    expect(start.letter).toBe(0);
    expect(boundsOf(quadsBetween(lines, start, end)[0])).toMatchObject({ x: 30, width: 10 });
  });
});

describe("findInLines", () => {
  it("ignores case, minds accents and goes on in the next line", async () => {
    const lines = await linesOf(run("Hợp đồng số", 20, 300), run("một và hợp đồng", 20, 280));
    expect(findInLines(lines, "HỢP ĐỒNG")).toHaveLength(2);
    expect(findInLines(lines, "hop dong")).toHaveLength(0);
    const [place] = findInLines(lines, "số  một");
    expect(place.map((quad) => boundsOf(quad).x)).toEqual([65, 20]);
    expect(findInLines(lines, "  ")).toEqual([]);
  });
});
