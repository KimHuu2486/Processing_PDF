// @vitest-environment node
import { describe, expect, it } from "vitest";

import { runOperation } from "../../test/operation";
import { inspectPdf, outputBytes, wordsOf } from "../../test/pdfTools";
import { documentOf, fileOf, plainPages } from "../../test/richPdf";
import headerFooter from "./header-footer.op";
import type { HeaderFooterInput } from "./operation";

const base = { header: {}, footer: {}, date: "2026-03-05", locale: "vi", startNumber: 1, facingPages: false, fontSize: 9, margin: 18, outputName: "dau.pdf" } as const;
const apply = async (count: number, overrides: Partial<HeaderFooterInput>) =>
  outputBytes((await runOperation(headerFooter, {
    file: await fileOf(await documentOf(plainPages(count))), range: { start: 1, end: count }, ...base, ...overrides,
  })).output);

describe("header and footer", () => {
  it("fills six places with tokens and Vietnamese text", async () => {
    const bytes = await apply(2, {
      header: { left: "Công ty Ánh Dương", right: "{date}" },
      footer: { center: "Trang {page}/{total}" },
    });
    const { pages } = await inspectPdf(bytes);
    expect(pages[1]).toContain("Công ty Ánh Dương");
    expect(pages[1]).toContain("05/03/2026");
    expect(pages[1]).toContain("Trang 2/2");
    const words = await wordsOf(bytes, 2);
    const [company, date, footer] = ["Công", "05/03/2026", "2/2"].map((text) => words.find((word) => word.text === text)!);
    expect(company.left).toBeCloseTo(18, 0);
    expect(date.right).toBeCloseTo(282, 0);
    expect(date.top).toBeLessThan(30);
    expect(footer.bottom).toBeGreaterThan(370);
  });

  it("writes the date in English order for English", async () => {
    expect((await inspectPdf(await apply(1, { locale: "en", header: { left: "{date}" } }))).pages[0]).toContain("Mar 5, 2026");
  });

  it("counts total pages of the file even for a part of it", async () => {
    const bytes = await apply(3, { range: { start: 2, end: 3 }, startNumber: 2, footer: { left: "{page} of {total}" } });
    expect((await inspectPdf(bytes)).pages.map((text) => /\d of \d/.exec(text)?.[0])).toEqual([undefined, "2 of 3", "3 of 3"]);
  });

  it("swaps left and right on even pages when facing", async () => {
    const bytes = await apply(2, { facingPages: true, header: { left: "TRONG" } });
    expect((await wordsOf(bytes, 1)).find(({ text }) => text === "TRONG")!.left).toBeCloseTo(18, 0);
    expect((await wordsOf(bytes, 2)).find(({ text }) => text === "TRONG")!.right).toBeCloseTo(282, 0);
  });

  it("shrinks long text so that neighbours never overlap", async () => {
    const long = "Báo cáo tài chính hợp nhất quý bốn năm hai nghìn không trăm hai mươi sáu";
    const bytes = await apply(1, { header: { left: long, right: long } });
    const words = (await wordsOf(bytes)).filter(({ top }) => top < 40).sort((a, b) => a.left - b.left);
    expect(words).toHaveLength(2 * long.split(" ").length);
    expect(words.at(0)!.left).toBeGreaterThanOrEqual(17);
    expect(words.at(-1)!.right).toBeLessThanOrEqual(283);
    words.slice(1).forEach((word, index) => expect(word.left).toBeGreaterThan(words[index].left));
    expect(words[16].left).toBeGreaterThan(words[15].right);
  });

  it.each<[Partial<HeaderFooterInput>, string]>([
    [{}, "page-numbers.error.empty"],
    [{ header: { left: "a" }, date: "05/03/2026" }, "page-numbers.error.settings"],
    [{ header: { left: "a" }, date: "2026-02-31" }, "page-numbers.error.settings"],
    [{ header: { left: "日本" } }, "page-numbers.error.characters"],
  ])("rejects %j", async (overrides, key) => {
    await expect(apply(1, overrides)).rejects.toMatchObject({ code: "invalid-input", info: { message: { key } } });
  });
});
