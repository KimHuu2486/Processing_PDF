import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderUi } from "../../../test/renderUi";
import type { EditorObject } from "./useEditorObjects";
import { PageObjects, type PageObjectsProps } from "./PageObjects";

// jsdom lays nothing out: the page is 600 x 800 points shown at half its size.
const page = { width: 600, height: 800 };
const rect = { left: 0, top: 0, width: 300, height: 400, right: 300, bottom: 400, x: 0, y: 0, toJSON: () => "" };

const objects: EditorObject[] = [
  { id: "a", pageIndex: 0, box: { x: 100, y: 100, width: 200, height: 100 } },
  { id: "b", pageIndex: 0, box: { x: 400, y: 600, width: 50, height: 50 } },
];

function setup(props: Partial<PageObjectsProps<EditorObject>> = {}) {
  const calls = { onSelect: vi.fn(), onChange: vi.fn(), onRemove: vi.fn() };
  const view = renderUi(
    <PageObjects page={page} objects={objects} selectedId={null} label={({ id }) => `Vùng ${id}`} {...calls} {...props} />,
  );
  const layer = view.container.querySelector<HTMLElement>("[data-page-objects]")!;
  layer.getBoundingClientRect = () => rect;
  layer.setPointerCapture = () => undefined;
  const drag = (element: Element, from: [number, number], to: [number, number], pointerType = "mouse") => {
    fireEvent.pointerDown(element, { button: 0, pointerId: 1, pointerType, clientX: from[0], clientY: from[1] });
    fireEvent.pointerMove(layer, { pointerId: 1, pointerType, clientX: to[0], clientY: to[1] });
    fireEvent.pointerUp(layer, { pointerId: 1, pointerType, clientX: to[0], clientY: to[1] });
  };
  return { ...view, ...calls, layer, drag, user: userEvent.setup() };
}

const object = (id: string) => screen.getByRole("button", { name: `Vùng ${id}` });

describe("PageObjects", () => {
  it("goes through the objects with Tab, which selects them", async () => {
    const { user, onSelect } = setup();
    await user.tab();
    expect(object("a")).toHaveFocus();
    expect(onSelect).toHaveBeenLastCalledWith("a");
    await user.tab();
    expect(onSelect).toHaveBeenLastCalledWith("b");
    expect(object("a")).toHaveAccessibleDescription(/phím mũi tên/i);
  });

  it("moves, resizes, removes and deselects from the keyboard", () => {
    const { onChange, onRemove, onSelect } = setup({ selectedId: "a" });
    fireEvent.keyDown(object("a"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("a", { x: 101, y: 100, width: 200, height: 100 }, expect.any(String));
    fireEvent.keyDown(object("a"), { key: "ArrowUp", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith("a", { x: 100, y: 90, width: 200, height: 100 }, expect.any(String));
    fireEvent.keyDown(object("a"), { key: "ArrowDown", altKey: true });
    expect(onChange).toHaveBeenLastCalledWith("a", { x: 100, y: 100, width: 200, height: 101 }, expect.any(String));
    fireEvent.keyDown(object("a"), { key: "Delete" });
    expect(onRemove).toHaveBeenCalledWith("a");
    fireEvent.keyDown(object("a"), { key: "Escape" });
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("drags with the mouse in page units, as one change to undo", () => {
    const { drag, onChange, onSelect } = setup();
    drag(object("a"), [60, 60], [80, 50]);
    expect(onSelect).toHaveBeenCalledWith("a");
    expect(onChange).toHaveBeenLastCalledWith("a", { x: 140, y: 80, width: 200, height: 100 }, expect.any(String));
    const first = onChange.mock.lastCall![2];
    drag(object("a"), [60, 60], [80, 50]);
    expect(onChange.mock.lastCall![2]).not.toBe(first);
  });

  it("ignores the jitter of a click", () => {
    const { drag, onChange } = setup();
    drag(object("a"), [60, 60], [61, 61]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("lets a finger scroll over an object until it is selected", () => {
    const { drag, onChange, rerender } = setup();
    expect(object("a")).not.toHaveClass("touch-none");
    drag(object("a"), [60, 60], [80, 50], "touch");
    expect(onChange).not.toHaveBeenCalled();
    rerender(
      <PageObjects page={page} objects={objects} selectedId="a" label={({ id }) => `Vùng ${id}`} onSelect={vi.fn()} onChange={onChange} onRemove={vi.fn()} />,
    );
    expect(object("a")).toHaveClass("touch-none");
    drag(object("a"), [60, 60], [80, 50], "touch");
    expect(onChange).toHaveBeenCalled();
  });

  it("resizes from a corner of the selected object", () => {
    const { container, drag, onChange } = setup({ selectedId: "a" });
    const corners = container.querySelectorAll("[data-corner]");
    expect(corners).toHaveLength(4);
    drag(container.querySelector('[data-corner="south-east"]')!, [150, 100], [160, 105]);
    expect(onChange).toHaveBeenLastCalledWith("a", { x: 100, y: 100, width: 220, height: 110 }, expect.any(String));
  });

  it("draws a new object, and takes a press without a drag as the end of the selection", () => {
    const onDraw = vi.fn();
    const { layer, drag, onSelect } = setup({ selectedId: "a", onDraw });
    expect(layer).toHaveClass("touch-none");
    drag(layer, [200, 20], [150, 60]);
    expect(onDraw).toHaveBeenCalledWith({ x: 300, y: 40, width: 100, height: 80 });
    onDraw.mockClear();
    drag(layer, [200, 20], [201, 20]);
    expect(onDraw).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("follows a pen across objects, and leaves two fingers to the browser", () => {
    const [onEnd, preview] = [vi.fn(), vi.fn(() => null)];
    const { layer, container, onSelect } = setup({ selectedId: "a", trace: { onEnd, preview } });
    expect(layer).toHaveClass("touch-pinch-zoom");
    expect(object("a")).toHaveClass("pointer-events-none");
    expect(container.querySelectorAll("[data-corner]")).toHaveLength(0);
    fireEvent.pointerDown(layer, { button: 0, pointerId: 1, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(layer, { pointerId: 1, clientX: 80, clientY: 50 });
    fireEvent.pointerMove(layer, { pointerId: 1, clientX: 400, clientY: 60 });
    fireEvent.pointerUp(layer, { pointerId: 1, clientX: 400, clientY: 60 });
    expect(preview).toHaveBeenLastCalledWith([{ x: 100, y: 100 }, { x: 160, y: 100 }, { x: 600, y: 120 }]);
    expect(onEnd).toHaveBeenCalledWith([{ x: 100, y: 100 }, { x: 160, y: 100 }, { x: 600, y: 120 }]);
    onEnd.mockClear();
    fireEvent.pointerDown(layer, { button: 0, pointerId: 1, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(layer, { pointerId: 1, clientX: 80, clientY: 50 });
    fireEvent.pointerCancel(layer, { pointerId: 1 });
    expect(onEnd).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("tells where the page was pressed while a drawing tool is active", () => {
    const onPress = vi.fn();
    const { layer, drag, onSelect } = setup({ onPress, onDraw: vi.fn() });
    drag(layer, [200, 20], [201, 20]);
    expect(onPress).toHaveBeenCalledWith({ x: 400, y: 40 });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("neither moves nor resizes what is fixed", () => {
    const { container, drag, onChange, onRemove } = setup({ selectedId: "a", mobility: ({ id }) => (id === "a" ? "fixed" : "fixed-size") });
    expect(container.querySelectorAll("[data-corner]")).toHaveLength(0);
    drag(object("a"), [60, 60], [80, 50]);
    fireEvent.keyDown(object("a"), { key: "ArrowRight" });
    fireEvent.keyDown(object("b"), { key: "ArrowRight", altKey: true });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(object("b"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledOnce();
    fireEvent.keyDown(object("a"), { key: "Delete" });
    expect(onRemove).toHaveBeenCalledWith("a");
  });

  it("does nothing while a job runs", () => {
    const { container, drag, onChange, onRemove } = setup({ selectedId: "a", isDisabled: true });
    expect(container.querySelectorAll("[data-corner]")).toHaveLength(0);
    fireEvent.keyDown(object("a"), { key: "Delete" });
    drag(object("a"), [60, 60], [80, 50]);
    expect(onChange).not.toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
  });
});
