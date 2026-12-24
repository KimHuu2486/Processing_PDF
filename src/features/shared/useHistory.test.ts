import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useHistory } from "./useHistory";

describe("useHistory", () => {
  it("undoes and redoes, and drops the redo steps after another change", () => {
    const { result } = renderHook(() => useHistory("a"));
    act(() => result.current.change("b"));
    act(() => result.current.change("c"));
    act(() => result.current.undo());
    expect(result.current.present).toBe("b");
    expect(result.current).toMatchObject({ canUndo: true, canRedo: true });
    act(() => result.current.redo());
    expect(result.current.present).toBe("c");
    act(() => result.current.undo());
    act(() => result.current.change("d"));
    expect(result.current.canRedo).toBe(false);
    act(() => result.current.reset("x"));
    expect(result.current).toMatchObject({ present: "x", canUndo: false, canRedo: false });
  });

  it("ignores steps that do not exist and changes that change nothing", () => {
    const { result } = renderHook(() => useHistory("a"));
    act(() => result.current.undo());
    act(() => result.current.redo());
    act(() => result.current.change("a"));
    expect(result.current).toMatchObject({ present: "a", canUndo: false });
  });

  it("undoes changes of one group together", () => {
    const { result } = renderHook(() => useHistory("a"));
    act(() => result.current.change("ab", "title"));
    act(() => result.current.change("abc", "title"));
    act(() => result.current.change("x", "page"));
    act(() => result.current.undo());
    expect(result.current.present).toBe("abc");
    act(() => result.current.change("abcd", "title"));
    act(() => result.current.undo());
    expect(result.current.present).toBe("abc");
    act(() => result.current.undo());
    expect(result.current).toMatchObject({ present: "a", canUndo: false });
  });
});
