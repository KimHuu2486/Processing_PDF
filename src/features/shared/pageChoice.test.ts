import { afterEach, describe, expect, it } from "vitest";

import { readPageChoice } from "./pageChoice";
import { routeOptionOrNone } from "./routeParam";

describe("readPageChoice", () => {
  it("means every page until pages are typed", () => {
    expect(readPageChoice("", 5)).toMatchObject({ pages: undefined, count: 5, hasProblem: false });
    expect(readPageChoice("", 5).includes(5)).toBe(true);
    const some = readPageChoice("4, 1-2", 5);
    expect(some).toMatchObject({ pages: [3, 0, 1], count: 3, hasProblem: false });
    expect([1, 3, 4].map(some.includes)).toEqual([true, false, true]);
  });

  it("reports pages that the file does not have", () => {
    expect(readPageChoice("6", 5)).toMatchObject({ pages: undefined, hasProblem: true });
  });
});

describe("routeOptionOrNone", () => {
  afterEach(() => {
    window.location.hash = "";
  });

  it("takes only a known value from the address", () => {
    window.location.hash = "#/page-colors?mode=invert&x=1";
    expect(routeOptionOrNone("mode", ["grayscale", "invert"])).toBe("invert");
    expect(routeOptionOrNone("mode", ["grayscale"])).toBeUndefined();
    expect(routeOptionOrNone("format", ["jpg"])).toBeUndefined();
  });
});
