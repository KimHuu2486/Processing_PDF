import { describe, expect, it } from "vitest";

import { layOutEdgeTexts } from "./edgeLayout";
import { localDate, tokenName, toOperationText } from "./tokens";

describe("tokens", () => {
  it("reads the tokens of both languages", () => {
    expect(toOperationText("Trang {trang} / {tổng}, {ngày}")).toBe("Trang {page} / {total}, {date}");
    expect(toOperationText("{page} {khác}")).toBe("{page} {khác}");
    expect(toOperationText(tokenName("total", "vi").normalize("NFD"))).toBe("{total}");
  });

  it("takes the day from the user's clock", () => {
    expect(localDate(new Date(2026, 2, 5, 0, 30))).toBe("2026-03-05");
    expect(localDate(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  });
});

describe("edge layout", () => {
  const widthOf = (text: string, size: number) => text.length * size;
  const options = { fontSize: 10, margin: 20, mirrored: false };

  it("places texts at the margins and shrinks those that would overlap", () => {
    const page = { width: 200, height: 100 };
    expect(layOutEdgeTexts(page, { top: { left: "ab" }, bottom: { right: "c" } }, widthOf, options)).toEqual([
      { text: "ab", x: 20, y: 72, size: 10 },
      { text: "c", x: 170, y: 22, size: 10 },
    ]);
    const [left, right] = layOutEdgeTexts(page, { top: { left: "a".repeat(15), right: "b" } }, widthOf, options)!;
    expect(left.size).toBe(5);
    expect(right.size).toBe(10);
  });

  it("has no place on a page smaller than its margins", () => {
    expect(layOutEdgeTexts({ width: 45, height: 100 }, { top: { left: "a" } }, widthOf, options)).toBeNull();
  });
});
