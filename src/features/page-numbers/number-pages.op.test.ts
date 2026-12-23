// @vitest-environment node
import { describe, expect, it } from "vitest";

import { runOperation } from "../../test/operation";
import { inspectPdf, outputBytes, wordsOf } from "../../test/pdfTools";
import { documentOf, fileOf, plainPages } from "../../test/richPdf";
import numberPages from "./number-pages.op";
import type { NumberPagesInput } from "./operation";

const base = {
  template: "Trang {page} / {total}",
  style: "decimal",
  startNumber: 1,
  position: "bottom-right",
  facingPages: false,
  fontSize: 10,
  margin: 20,
  outputName: "so.pdf",
} as const;
const number = async (count: number, overrides: Partial<NumberPagesInput> = {}) =>
  outputBytes((await runOperation(numberPages, {
    file: await fileOf(await documentOf(plainPages(count))), range: { start: 1, end: count }, ...base, ...overrides,
  })).output);
/** The page's own word is P1, P2 and so on. */
const added = async (bytes: Uint8Array) => (await inspectPdf(bytes)).pages.map((text) => text.replace(/P\d+/, "").replace(/\s+/g, " ").trim());

describe("number pages", () => {
  it("fills in the number and the last number of the range", async () => {
    expect(await added(await number(4, { range: { start: 2, end: 4 }, startNumber: 5 }))).toEqual(["", "Trang 5 / 7", "Trang 6 / 7", "Trang 7 / 7"]);
  });

  it.each([
    ["roman-lower", 3, ["iii", "iv"]],
    ["roman-upper", 1998, ["MCMXCVIII", "MCMXCIX"]],
    ["letters-upper", 26, ["Z", "AA"]],
    ["letters-lower", 1, ["a", "b"]],
  ] as const)("writes %s numbers", async (style, startNumber, expected) => {
    expect(await added(await number(2, { style, startNumber, template: "{page}" }))).toEqual(expected);
  });

  it("puts a prefix in front", async () => {
    expect(await added(await number(1, { template: "Phụ lục A-{page}" }))).toEqual(["Phụ lục A-1"]);
  });

  it("mirrors left and right on facing pages", async () => {
    const bytes = await number(2, { facingPages: true, template: "{page}" });
    const [right, left] = [await wordsOf(bytes, 1), await wordsOf(bytes, 2)].map((words) => words.find(({ text }) => /^\d$/.test(text))!);
    expect(right.right).toBeCloseTo(280, 0);
    expect(left.left).toBeCloseTo(20, 0);
  });

  it("follows rotation and the visible box", async () => {
    const document = await documentOf([90, 180, 270].map((rotation) => ({ media: [30, 40, 400, 500] as [number, number, number, number], crop: [50, 70, 200, 300] as [number, number, number, number], rotation: rotation as 90 })));
    const bytes = await number(3, { file: await fileOf(document), template: "{page}", position: "top-left" });
    for (const page of [1, 2, 3]) {
      const word = (await wordsOf(bytes, page)).find(({ text }) => text === String(page))!;
      expect(word.left, `page ${page}`).toBeCloseTo(20, 0);
      expect(word.top, `page ${page}`).toBeGreaterThan(14);
      expect(word.top, `page ${page}`).toBeLessThan(24);
    }
  });

  it.each<[Partial<NumberPagesInput>, string]>([
    [{ template: "Trang" }, "page-numbers.error.no-page-token"],
    [{ style: "roman-lower", startNumber: 0 }, "page-numbers.error.style-range"],
    [{ style: "roman-lower", startNumber: 3999 }, "page-numbers.error.style-range"],
    [{ template: "页 {page}" }, "page-numbers.error.characters"],
    [{ fontSize: 100 }, "page-numbers.error.settings"],
    [{ startNumber: 1.5 }, "page-numbers.error.settings"],
    [{ range: { start: 1, end: 9 } }, "core.error.page-range"],
  ])("rejects %j", async (overrides, key) => {
    await expect(number(2, overrides)).rejects.toMatchObject({ code: "invalid-input", info: { message: { key } } });
  });

  it("names a page that is too narrow for the margins", async () => {
    const document = await documentOf([{}, { media: [0, 0, 40, 400] }]);
    await expect(number(2, { file: await fileOf(document), margin: 30 })).rejects.toMatchObject({
      info: { message: { key: "page-numbers.error.page-too-small", params: { page: 2 } } },
    });
  });
});
