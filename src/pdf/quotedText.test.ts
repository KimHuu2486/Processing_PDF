import { describe, expect, it } from "vitest";

import { removedText } from "./quotedText";

describe("text that repeats a removed one", () => {
  const removed = removedText(["Số CCCD: 012345678901 của ông Nguyễn Văn An", "Lan", "7"]);

  it.each([
    "Hồ sơ Nguyễn Văn An 2024",
    "NGUYỄN VĂN AN".normalize("NFD"),
    "Căn cước 012345678901",
    "Lan",
    "Ghi chú cho Lan, gấp",
    "Nguyễn Văn",
    "https://example.com/?q=100%&ten=Nguy%E1%BB%85n%20V%C4%83n%20An",
    "<p>Nguy&#7877;n <b>V</b>&#x103;n An</p>",
  ])("finds %j", (text) => expect(removed.isQuotedIn(text)).toBe(true));

  it.each(["Lanh lợi", "Chương 7", "của", "", "Mục lục", "Nguyễn Thị Bình"])("ignores %j", (text) =>
    expect(removed.isQuotedIn(text)).toBe(false));

  it("only counts full repetitions in long texts, however they are spaced", () => {
    expect(removed.isRepeatedIn("x S ố CC CD 0123 45678901 của ông Nguyễn Vă n An y")).toBe(true);
    expect(removed.isRepeatedIn("ông Nguyễn Văn An")).toBe(false);
  });

  it("compares titles more closely", () => {
    expect(removed.isMentionedIn("Gặp Văn An")).toBe(true);
    expect(removedText(["Client: Quam Bao"]).isMentionedIn("Contract Quam Bao")).toBe(true);
    expect(removedText(["Ly"]).isMentionedIn("Contract Ly")).toBe(true);
    expect(removedText(["Ly"]).isMentionedIn("Lyrics")).toBe(false);
    expect(removed.isSimilarTo("Ông An")).toBe(true);
    expect(removed.isSimilarTo("Mục lục")).toBe(false);
  });

  it("does not take ordinary names in a file for quotes", () => {
    const words = removedText(["Table of figures", "Nguyen Van An"]);
    for (const text of ["Table", "Figure1", "P", "F1", "Im0", "DeviceRGB"]) expect(words.isNamedIn(text)).toBe(false);
    expect(words.isNamedIn("NguyenVanAn")).toBe(true);
  });

  it("finds a text in data of any kind", () => {
    const words = removedText(["Zyxwvut Quamber"]);
    expect(words.isStoredIn(new TextEncoder().encode("xx ZYXWVUT QUAMBER yy"))).toBe(true);
    expect(words.isStoredIn(new Uint8Array(Buffer.from("Zyxwvut Quamber", "utf16le")))).toBe(true);
    expect(words.isStoredIn(new TextEncoder().encode("Zyxwvut"))).toBe(false);
  });

  it("knows when there is nothing to compare", () => {
    expect(removedText(["", " 7 "]).isEmpty).toBe(true);
    expect(removed.isEmpty).toBe(false);
  });
});
