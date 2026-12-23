// @vitest-environment node
import { describe, expect, it } from "vitest";

import { runOperation } from "../../test/operation";
import { inspectPdf, outputBytes } from "../../test/pdfTools";
import { addLink, addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import type { SplitMethod } from "./operation";
import splitFiles from "./split-files.op";

async function split(count: number, method: SplitMethod, name = "Báo cáo.pdf") {
  const { output } = await runOperation(splitFiles, {
    file: await fileOf(await documentOf(plainPages(count)), name),
    method,
  });
  const files = [];
  for (const [index, file] of output.files.entries()) {
    files.push({ name: file.name, pages: (await inspectPdf(await outputBytes(output, index))).pages });
  }
  return files;
}

describe("split into files", () => {
  it("writes one file per range, in the given order and with overlaps", async () => {
    expect(await split(5, { kind: "ranges", ranges: [{ start: 4, end: 5 }, { start: 1, end: 1 }, { start: 1, end: 4 }] })).toEqual([
      { name: "Báo cáo_4-5.pdf", pages: ["P4", "P5"] },
      { name: "Báo cáo_1.pdf", pages: ["P1"] },
      { name: "Báo cáo_1-4.pdf", pages: ["P1", "P2", "P3", "P4"] },
    ]);
  });

  it("gives equal ranges different names", async () => {
    const range = { start: 1, end: 1 };
    expect((await split(1, { kind: "ranges", ranges: [range, range] })).map(({ name }) => name)).toEqual([
      "Báo cáo_1.pdf",
      "Báo cáo_1 (2).pdf",
    ]);
  });

  it("writes every page to its own file, named so that they sort", async () => {
    const files = await split(10, { kind: "single" });
    expect(files).toHaveLength(10);
    expect(files[0]).toEqual({ name: "Báo cáo_01.pdf", pages: ["P1"] });
    expect(files[9]).toEqual({ name: "Báo cáo_10.pdf", pages: ["P10"] });
  });

  it("cuts after every N pages and keeps the shorter rest", async () => {
    expect((await split(5, { kind: "every", size: 2 })).map(({ pages }) => pages)).toEqual([["P1", "P2"], ["P3", "P4"], ["P5"]]);
  });

  it("collects odd pages, even pages or both", async () => {
    expect((await split(5, { kind: "parity", pages: "odd" })).map(({ pages }) => pages)).toEqual([["P1", "P3", "P5"]]);
    expect((await split(5, { kind: "parity", pages: "even" })).map(({ pages }) => pages)).toEqual([["P2", "P4"]]);
    expect(await split(3, { kind: "parity", pages: "both" })).toEqual([
      { name: "Báo cáo_odd.pdf", pages: ["P1", "P3"] },
      { name: "Báo cáo_even.pdf", pages: ["P2"] },
    ]);
  });

  it("says in which file a link was lost", async () => {
    const document = await documentOf(plainPages(3));
    addLink(document.getPage(1), document.getPage(2));
    addOutline(document);
    const { output } = await runOperation(splitFiles, {
      file: await fileOf(document, "a.pdf"),
      method: { kind: "every", size: 2 },
    });
    expect(output.warnings).toEqual([
      { key: "core.copy.link-target-removed", params: { pages: "2 (a_1-2.pdf)" } },
      { key: "core.copy.bookmarks-removed" },
    ]);
  });

  it.each<[string, SplitMethod, string]>([
    ["no ranges", { kind: "ranges", ranges: [] }, "split.error.no-ranges"],
    ["a range past the end", { kind: "ranges", ranges: [{ start: 1, end: 3 }] }, "core.error.page-range"],
    ["a zero step", { kind: "every", size: 0 }, "split.error.every"],
    ["a fractional step", { kind: "every", size: 1.5 }, "split.error.every"],
    ["even pages of one page", { kind: "parity", pages: "even" }, "split.error.no-even-pages"],
    ["an unknown method", { kind: "half" } as unknown as SplitMethod, "core.error.invalid-input"],
  ])("rejects %s", async (_, method, key) => {
    const pages = method.kind === "parity" ? 1 : 2;
    await expect(split(pages, method)).rejects.toMatchObject({ code: "invalid-input", info: { message: { key } } });
  });
});
