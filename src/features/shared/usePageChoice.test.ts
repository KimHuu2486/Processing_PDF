import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { routeOptionOrNone } from "./routeParam";
import { usePageChoice } from "./usePageChoice";

describe("usePageChoice", () => {
  it("means every page until pages are typed", () => {
    const { result } = renderHook(() => usePageChoice(5));
    expect(result.current).toMatchObject({ pages: undefined, count: 5, hasProblem: false });
    expect(result.current.includes(5)).toBe(true);
    act(() => result.current.onChange("4, 1-2"));
    expect(result.current).toMatchObject({ pages: [3, 0, 1], count: 3, hasProblem: false });
    expect([1, 3, 4].map(result.current.includes)).toEqual([true, false, true]);
  });

  it("reports pages that the file does not have", () => {
    const { result } = renderHook(() => usePageChoice(5));
    act(() => result.current.onChange("6"));
    expect(result.current).toMatchObject({ pages: undefined, hasProblem: true });
    act(() => result.current.reset());
    expect(result.current.hasProblem).toBe(false);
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
