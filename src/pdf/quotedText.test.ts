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

  it("knows when there is nothing to compare", () => {
    expect(removedText(["", " 7 "]).isEmpty).toBe(true);
    expect(removed.isEmpty).toBe(false);
  });
});
