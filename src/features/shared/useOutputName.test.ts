import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useOutputName } from "./useOutputName";

describe("useOutputName", () => {
  it("follows the suggestion until the user types", () => {
    const { result, rerender } = renderHook(({ name }) => useOutputName(name), {
      initialProps: { name: "a_pages_1-2.pdf" },
    });
    expect(result.current.value).toBe("a_pages_1-2");
    rerender({ name: "a_pages_1-3.pdf" });
    expect(result.current.fileName).toBe("a_pages_1-3.pdf");
    act(() => result.current.onChange("báo cáo"));
    rerender({ name: "a_pages_1-4.pdf" });
    expect(result.current.fileName).toBe("báo cáo.pdf");
    act(() => result.current.reset());
    expect(result.current.fileName).toBe("a_pages_1-4.pdf");
  });

  it("keeps the extension of other kinds of files", () => {
    const { result } = renderHook(() => useOutputName("bang.xlsx", ".xlsx"));
    expect(result.current).toMatchObject({ value: "bang", extension: ".xlsx", fileName: "bang.xlsx" });
    act(() => result.current.onChange("quý 4"));
    expect(result.current.fileName).toBe("quý 4.xlsx");
  });

  it("makes a typed name safe and falls back when it is empty", () => {
    const { result } = renderHook(() => useOutputName("a_merged.pdf"));
    act(() => result.current.onChange("a/b.pdf"));
    expect(result.current.fileName).toBe("a-b.pdf");
    act(() => result.current.onChange("  "));
    expect(result.current.fileName).toBe("a_merged.pdf");
  });
});
