// @vitest-environment node
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFNumber, type PDFObject, type PDFPage, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { textInputs } from "../../../e2e/fixtures";
import { blockDifference, pixel, popplerRender, popplerText, qpdfCheck, runNative, withoutNativeTools } from "../../test/native";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import markdownToPdf from "./markdown-to-pdf.op";
import type { TextToPdfInput } from "./operation";
import txtToPdf from "./txt-to-pdf.op";

async function run(operation: typeof txtToPdf, source: string | Uint8Array, options: Partial<TextToPdfInput> = {}) {
  const { output } = await runOperation(operation, { file: inputFile(source, "ghi chú.txt"), outputName: "out.pdf", ...options });
  const { blob } = output.files[0];
  await qpdfCheck(blob);
  return { blob, output, document: await openOutput(output) };
}
const txt = (source: string | Uint8Array, options?: Partial<TextToPdfInput>) => run(txtToPdf, source, options);
const markdown = (source: string | Uint8Array, options?: Partial<TextToPdfInput>) => run(markdownToPdf, source, options);

interface Word { text: string; page: number; xMin: number; yMin: number; xMax: number; yMax: number }

/** Every word with its box, in points from the top left. */
async function words(blob: Blob): Promise<Word[]> {
  const { stdout } = await runNative(blob, "pdftotext", "-bbox", "$file", "-");
  let page = 0;
  return stdout.split("\n").flatMap((line) => {
    if (line.includes("<page ")) page += 1;
    const match = /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*)<\/word>/.exec(line);
    if (!match) return [];
    const [xMin, yMin, xMax, yMax] = match.slice(1, 5).map(Number);
    return [{ text: match[5], page, xMin, yMin, xMax, yMax }];
  });
}

const tidy = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean).join("\n");

describe.skipIf(withoutNativeTools)("txt-to-pdf operation", () => {
  const samples = textInputs();

  it.each(["utf8", "utf8Bom", "utf16", "crlf"] as const)("reads %s", async (key) => {
    const { blob, output } = await txt(samples[key]);
    expect(tidy((await popplerText(blob))[0])).toBe(samples.utf8.toString("utf8").trim());
    expect(output.warnings).toEqual([]);
  });

  it("keeps every word in order inside the margins, over several pages", async () => {
    const source = Array.from({ length: 900 }, (_, index) => `từ${index}`).join(" ").repeat(3);
    const { blob, document } = await txt(source, { pageSize: "letter", fontSize: 14 });
    expect(document.getPageCount()).toBeGreaterThan(2);
    expect(document.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    const found = await words(blob);
    expect(found.map(({ text }) => text).join(" ")).toBe(source);
    for (const { xMin, xMax, yMin, yMax } of found) {
      expect(xMin).toBeGreaterThan(55);
      expect(xMax).toBeLessThan(612 - 55);
      expect(yMin).toBeGreaterThan(50);
      expect(yMax).toBeLessThan(792 - 50);
    }
  });

  it("breaks a word that is longer than a line without losing characters", async () => {
    const { blob } = await txt(samples.longLine);
    const found = await words(blob);
    expect(found.map(({ text }) => text).join("")).toBe(samples.longLine.toString().trim());
    expect(Math.max(...found.map(({ xMax }) => xMax))).toBeLessThan(596 - 55);
  });

  it("keeps line breaks, empty lines, indentation, tabs and form feeds", async () => {
    const { blob, document } = await txt("một\n\n    hai\nb\tba\f\nbốn\f");
    expect(document.getPageCount()).toBe(2);
    const [one, two, b, three, four] = await words(blob);
    expect(two.yMin - one.yMin).toBeCloseTo(2 * 11 * 1.45, 0);
    expect(two.xMin - one.xMin).toBeGreaterThan(8);
    expect(three.xMin).toBeGreaterThan(b.xMax + 10);
    expect(four).toMatchObject({ text: "bốn", page: 2 });
  });

  it("names characters that the font does not have", async () => {
    const { output } = await txt("Xin chào 漢字 😀");
    expect(output.warnings).toEqual([{ key: "text-to-pdf.missing-characters", params: { characters: "漢 字 😀" } }]);
  });

  it("reads old Vietnamese Windows files and says that it guessed", async () => {
    // "Tiếng Việt" in windows-1258: ê + acute, ê + dot below.
    const bytes = Uint8Array.from([0x54, 0x69, 0xea, 0xec, 0x6e, 0x67, 0x20, 0x56, 0x69, 0xea, 0xf2, 0x74]);
    const { blob, output } = await txt(bytes);
    expect(tidy((await popplerText(blob))[0])).toBe("Tiếng Việt");
    expect(output.warnings).toEqual([{ key: "text-to-pdf.encoding-guessed" }]);
  });

  it("refuses empty and binary files, and unusable settings", async () => {
    await expect(txt(" \n\t")).rejects.toMatchObject({ code: "invalid-input", info: { message: { key: "text-to-pdf.empty" } } });
    await expect(txt(new Uint8Array([80, 75, 3, 4, 0, 0, 1]))).rejects.toMatchObject({ code: "unsupported-file" });
    await expect(txt("a", { fontSize: 0 })).rejects.toMatchObject({ code: "invalid-input" });
    await expect(txt("a", { pageSize: "a0" as "a4" })).rejects.toMatchObject({ code: "invalid-input" });
  });

  it("writes one font entry per page, however many lines there are", async () => {
    const { document } = await txt("dòng\n".repeat(200));
    const fonts = document.getPage(0).node.Resources()!.lookup(PDFName.of("Font"), PDFDict);
    expect(fonts.keys()).toHaveLength(1);
  });
});

/** Bookmark titles as a nested list, with the page and height they lead to. */
function readOutline(document: Awaited<ReturnType<typeof openOutput>>) {
  const read = (parent: PDFDict): unknown[] => {
    const items: unknown[] = [];
    let item = parent.lookupMaybe(PDFName.of("First"), PDFDict);
    for (; item; item = item.lookupMaybe(PDFName.of("Next"), PDFDict)) {
      const target = item.lookup(PDFName.of("Dest"), PDFArray);
      const page = document.getPages().findIndex(({ ref }) => ref === target.get(0));
      const children = read(item);
      const title = item.lookup(PDFName.of("Title"), PDFHexString).decodeText();
      expect(target.lookup(3, PDFNumber).asNumber()).toBeGreaterThan(56);
      items.push(children.length ? [title, page, children] : [title, page]);
    }
    return items;
  };
  const root = document.catalog.lookupMaybe(PDFName.of("Outlines"), PDFDict);
  return root ? read(root) : [];
}

function links(page: PDFPage): string[] {
  return (page.node.Annots()?.asArray() ?? []).map((item: PDFObject) => {
    const action = page.doc.context.lookup(item, PDFDict).lookup(PDFName.of("A"), PDFDict);
    return action.lookup(PDFName.of("URI"), PDFString).decodeText();
  });
}

describe.skipIf(withoutNativeTools)("markdown-to-pdf operation", () => {
  it("turns headings into nested bookmarks and keeps them with their text", async () => {
    const filler = "Đoạn văn.\n\n".repeat(33);
    const { document, blob } = await markdown(`# Một\n\n### Một *ba*\n\n## Hai & hai\n\n${filler}# Cuối\n\nNội dung cuối\n`);
    expect(readOutline(document)).toEqual([["Một", 0, [["Một ba", 0], ["Hai & hai", 0]]], ["Cuối", 1]]);
    const found = await words(blob);
    const last = found.filter(({ text }) => text === "Cuối" || text === "cuối");
    expect(last.map(({ page }) => page)).toEqual([2, 2]);
  });

  it("aligns table columns, wraps cells and repeats the header on each page", async () => {
    const rows = Array.from({ length: 70 }, (_, index) => `| m${index} | ${"mô tả dài ".repeat(12)}| ${index}.000 |`);
    const { blob, document } = await markdown(`| Mã | Mô tả | Giá |\n|---|:-:|--:|\n${rows.join("\n")}\n`);
    expect(document.getPageCount()).toBeGreaterThan(2);
    const found = await words(blob);
    const headers = found.filter(({ text }) => text === "Mã");
    expect(headers.map(({ page }) => page)).toEqual(document.getPageIndices().map((index) => index + 1));
    const prices = found.filter(({ text }) => /^\d+\.000$/.test(text));
    expect(prices.map(({ text }) => text)).toEqual(rows.map((_, index) => `${index}.000`));
    const rights = prices.map(({ xMax }) => xMax);
    expect(Math.max(...rights) - Math.min(...rights)).toBeLessThan(1);
    expect(Math.max(...found.map(({ xMax }) => xMax))).toBeLessThan(540);
    expect(Math.max(...found.map(({ yMax }) => yMax))).toBeLessThan(842 - 50);
    expect(found.filter(({ text }) => text === "dài")).toHaveLength(70 * 12);
  });

  it("splits a table row that is taller than a page", async () => {
    const cell = Array.from({ length: 1500 }, (_, index) => `w${index}`).join(" ");
    const { blob, document } = await markdown(`| A | B |\n|---|---|\n| ${cell} | x |\n`);
    expect(document.getPageCount()).toBeGreaterThan(1);
    const found = (await words(blob)).map(({ text }) => text).filter((text) => /^w\d+$/.test(text));
    expect(found).toEqual(cell.split(" "));
  });

  it("numbers lists, nests them and marks tasks", async () => {
    const { blob } = await markdown("3. ba\n4. bốn\n   - con\n     - cháu\n\n- [x] xong\n- [ ] chưa\n");
    const text = tidy((await popplerText(blob))[0]).replace(/[^\S\n]+/g, " ");
    expect(text).toBe("3. ba\n4. bốn\n• con\n• cháu\n• [x] xong\n• [ ] chưa");
    const at = (word: string, all: Word[]) => all.find((item) => item.text === word)!.xMin;
    const all = await words(blob);
    expect(at("con", all)).toBeGreaterThan(at("bốn", all));
    expect(at("cháu", all)).toBeGreaterThan(at("con", all));
  });

  it("keeps code as written, in a fixed width where the font allows", async () => {
    const { blob } = await markdown("```\nif (a) {\n    b &amp; \"c\"\n}\nmmmm|\niiii|\n```\n\n`lệnh` và `x_y`\n");
    const text = (await popplerText(blob))[0];
    expect(text).toContain("if (a) {");
    expect(text).toContain('b &amp; "c"');
    expect(text).toContain("lệnh và x_y");
    const bars = (await words(blob)).filter((word) => word.text.endsWith("|"));
    expect(bars[0].xMax).toBeCloseTo(bars[1].xMax, 1);
  });

  it("links only to web and mail addresses", async () => {
    const { document, blob } = await markdown("[a](https://example.com/(x)?q=ế) [b](javascript:alert(1)) <c@example.com> [d](./e.md)\n");
    expect(links(document.getPage(0))).toEqual(["https://example.com/(x)?q=%E1%BA%BF", "mailto:c@example.com"]);
    expect((await popplerText(blob))[0].trim()).toBe("a b c@example.com d");
  });

  it("leaves out markup and images, keeps the text around them, and says so", async () => {
    const { blob, output } = await markdown(textInputs().markdown);
    const text = (await popplerText(blob))[0];
    expect(text).toContain("const x = 1;");
    expect(text).toContain("remote");
    expect(text).not.toContain("__pwned");
    expect(output.warnings).toEqual([{ key: "text-to-pdf.images-skipped" }, { key: "text-to-pdf.html-skipped" }]);
    const inline = await markdown("a <b>đậm</b> 1<br>2 &lt;i&gt; <!-- ẩn -->\n");
    expect(tidy((await popplerText(inline.blob))[0])).toBe("a đậm 1\n2 <i>");
  });

  it("shows emphasis", async () => {
    const plain = (await popplerRender((await markdown("chữ mẫu\n")).blob, 144))[0];
    for (const source of ["**chữ mẫu**", "*chữ mẫu*", "~~chữ mẫu~~", "> chữ mẫu"]) {
      expect(blockDifference((await popplerRender((await markdown(source)).blob, 144))[0], plain), source).toBeGreaterThan(5);
    }
  });

  it("slants italic text without leaving the line", async () => {
    const { blob } = await markdown("trướcsau *nghiêngnghiêngnghiêng*\n");
    const [page] = await popplerRender(blob, 72);
    // Measured without the slant: poppler orders and cuts sloping words differently.
    const plain = await markdown("trướcsau nghiêngnghiêngnghiêng\n");
    const italic = (await words(plain.blob)).find(({ text }) => text.startsWith("nghiêng"))!;
    // At the far end of the word: ink on the line, none above or below it.
    const inked = (from: number, to: number) => {
      for (let y = from; y < to; y += 1) {
        for (let x = Math.floor(italic.xMax) - 30; x < italic.xMax; x += 1) if (pixel(page, x, y)[0] < 200) return true;
      }
      return false;
    };
    expect(inked(56, 56 + 16)).toBe(true);
    expect(inked(30, 56)).toBe(false);
    expect(inked(56 + 17, 100)).toBe(false);
  });

  it("stays on the page when lists are nested very deeply", async () => {
    const source = Array.from({ length: 40 }, (_, depth) => `${"  ".repeat(depth)}- mục${depth}`).join("\n");
    const found = await words((await markdown(source)).blob);
    expect(found.filter(({ text }) => text.startsWith("mục"))).toHaveLength(40);
    expect(Math.max(...found.map(({ xMax }) => xMax))).toBeLessThan(540);
  });
});
