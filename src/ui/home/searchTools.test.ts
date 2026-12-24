import { describe, expect, it } from "vitest";

import { sampleTools } from "../test/sampleTools";
import { foldText, searchTools } from "./searchTools";

const vi = sampleTools("vi");
const ids = (query: string, tools = vi) => searchTools(tools, query).map((tool) => tool.id);

describe("foldText", () => {
  it.each([
    ["Đổi thứ tự TRANG", "doi thu tu trang"],
    ["Đổi".normalize("NFD"), "doi"],
    ["  PDF/A,  nén… ", "pdf a nen"],
  ])("folds %j to %j", (text, folded) => {
    expect(foldText(text)).toBe(folded);
  });
});

describe("searchTools", () => {
  it.each([
    ["gop pdf", "merge"],
    ["Gộp PDF", "merge"],
    ["tach trang", "split"],
    ["pdf sang anh", "pdf-to-images"],
    ["nen", "compress"],
    ["jpg to pdf", "images-to-pdf"],
    ["dat mat khau", "protect"],
    ["đóng dấu", "watermark"],
  ])("finds %j first as %s", (query, first) => {
    expect(ids(query)[0]).toBe(first);
  });

  it("lists both directions for a format, with the one that makes a PDF first", () => {
    expect(ids("word").slice(0, 2)).toEqual(["word-to-pdf", "pdf-to-word"]);
    expect(ids("docx").slice(0, 2)).toEqual(["word-to-pdf", "pdf-to-word"]);
    expect(ids("word", sampleTools("en")).slice(0, 2)).toEqual(["word-to-pdf", "pdf-to-word"]);
    expect(ids("png").slice(0, 2)).toEqual(["images-to-pdf", "pdf-to-images"]);
  });

  it("also lists tools that match by separate words", () => {
    expect(ids("tach trang")).toContain("extract-pages");
    expect(ids("jpg to pdf")).toContain("pdf-to-images");
  });

  it("ranks name, then alias, then word, then description", () => {
    const tool = (id: string, title: string, aliases: string[], description: string) => ({
      ...vi[0]!,
      id,
      title,
      aliases,
      description,
    });
    const tools = [
      tool("description", "A", [], "has zebra"),
      tool("word", "Big zebra", [], ""),
      tool("alias", "B", ["zebra crossing"], ""),
      tool("name", "Zebra", [], ""),
    ];
    expect(ids("zeb", tools)).toEqual(["name", "alias", "word", "description"]);
  });

  it("returns nothing for an empty or unknown query", () => {
    expect(ids("  ")).toEqual([]);
    expect(ids("xyzzy")).toEqual([]);
  });
});
