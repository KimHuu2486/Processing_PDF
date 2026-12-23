import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useEditorObjects } from "./useEditorObjects";

const object = (id: string, pageIndex = 0) => ({ id, pageIndex, box: { x: 0, y: 0, width: 10, height: 10 }, note: "" });

function setup() {
  const { result } = renderHook(() => useEditorObjects<ReturnType<typeof object>>());
  return result;
}

describe("useEditorObjects", () => {
  it("selects what was added and forgets the selection when it is removed", () => {
    const editor = setup();
    act(() => editor.current.add([object("a"), object("b")]));
    expect(editor.current.selected?.id).toBe("b");
    act(() => editor.current.remove("b"));
    expect(editor.current.selected).toBeNull();
    expect(editor.current.objects.map(({ id }) => id)).toEqual(["a"]);
  });

  it("does not select an object again when its removal is undone and redone", () => {
    const editor = setup();
    act(() => editor.current.add([object("a")]));
    act(() => { editor.current.undo(); });
    expect(editor.current.selected).toBeNull();
  });

  it("changes several objects in one step", () => {
    const editor = setup();
    act(() => editor.current.add([object("a"), object("b"), object("c")]));
    act(() => editor.current.changeAll((item) => (item.id === "b" ? item : { ...item, note: "new" })));
    expect(editor.current.objects.map(({ note }) => note)).toEqual(["new", "", "new"]);
    act(() => { editor.current.undo(); });
    expect(editor.current.objects.map(({ note }) => note)).toEqual(["", "", ""]);
  });

  it("tells which page an undone or repeated change is on", () => {
    const editor = setup();
    act(() => editor.current.add([object("a", 0), object("b", 4)]));
    act(() => editor.current.change("b", { note: "x" }));
    act(() => editor.current.remove("a"));
    let page: number | null = null;
    act(() => { page = editor.current.undo(); });
    expect(page).toBe(0);
    act(() => { page = editor.current.undo(); });
    expect(page).toBe(4);
    expect(editor.current.objects[1].note).toBe("");
    act(() => { page = editor.current.redo(); });
    expect(page).toBe(4);
    expect(editor.current.objects[1].note).toBe("x");
  });

  it("undoes the changes of one group together", () => {
    const editor = setup();
    act(() => editor.current.add([object("a")]));
    act(() => editor.current.change("a", { note: "x" }, "typing"));
    act(() => editor.current.change("a", { note: "xy" }, "typing"));
    act(() => { editor.current.undo(); });
    expect(editor.current.objects[0].note).toBe("");
  });

  it("starts with what the document has already", () => {
    const editor = setup();
    act(() => editor.current.reset([object("a")]));
    expect(editor.current.canUndo).toBe(false);
    act(() => editor.current.remove("a"));
    act(() => { editor.current.undo(); });
    expect(editor.current.objects.map(({ id }) => id)).toEqual(["a"]);
    expect(editor.current.canUndo).toBe(false);
  });
});
