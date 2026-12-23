import { expect, it } from "vitest";

import { wrapText } from "./textLayout";

const measure = (line: string, size: number) => line.length * size;
const wrap = (text: string, letters: number) => wrapText(text, 1, letters, measure);

it("breaks between words and keeps the breaks of the user", () => {
  expect(wrap("một hai ba\n\nbốn", 7)).toEqual(["một hai", "ba", "", "bốn"]);
  expect(wrap("một  hai", 20)).toEqual(["một  hai"]);
  expect(wrap("  thụt vào", 20)).toEqual(["  thụt vào"]);
  expect(wrap("", 20)).toEqual([""]);
});

it("breaks a word that is wider than the line", () => {
  expect(wrap("ab cdefgh i", 3)).toEqual(["ab", "cde", "fgh", "i"]);
});

it("does not break a line that fits exactly, or separate accents", () => {
  expect(wrap("một hai", 7)).toEqual(["một hai"]);
  expect(wrap("e\u0302\u0301e\u0302\u0301", 1)).toEqual(["ế", "ế"]);
});
