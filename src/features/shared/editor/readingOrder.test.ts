import { expect, it } from "vitest";

import { readingOrder } from "./readingOrder";

const at = (id: string, x: number, y: number, height = 20, pageIndex = 0) => ({ id, pageIndex, box: { x, y, width: 50, height } });

it("goes page by page, row by row and from left to right", () => {
  const items = [at("d", 10, 5, 20, 1), at("c", 10, 60), at("b", 200, 8), at("a", 10, 12), at("e", 200, 100)];
  expect(readingOrder(items).map(({ id }) => id)).toEqual(["a", "b", "c", "e", "d"]);
});

it("does not take the rows beside a tall box as one row with it", () => {
  const items = [at("tall", 10, 0, 40), at("second", 200, 30), at("first", 200, 0)];
  expect(readingOrder(items).map(({ id }) => id)).toEqual(["tall", "first", "second"]);
});
