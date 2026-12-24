import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useLayoutEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderUi } from "../test/render";
import { MoveDialog } from "./MoveDialog";
import { PageGrid, type PageGridProps } from "./PageGrid";
import { moveBlock } from "./pageGridMath";
import { SelectionBar } from "./SelectionBar";
import { SelectPagesDialog } from "./SelectPagesDialog";

const makePages = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: `p${index + 1}`, original: index + 1 }));

const spies = { onMove: vi.fn(), onDelete: vi.fn(), onRotate: vi.fn() };
let current: { order: string[]; selected: string[] };
type Page = ReturnType<typeof makePages>[number];

function Host({ count, ...props }: { count: number } & Partial<PageGridProps<Page>>) {
  const [pages, setPages] = useState(() => makePages(count));
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  useLayoutEffect(() => {
    current = { order: pages.map((page) => page.id), selected: [...selected] };
  });
  return (
    <div style={{ height: 600 }}>
      <PageGrid
        pages={pages}
        selected={selected}
        onSelectedChange={setSelected}
        renderPage={(page) => <span>{page.original}</span>}
        onDelete={spies.onDelete}
        onRotate={spies.onRotate}
        onMove={(ids, index) => {
          spies.onMove(ids, index);
          setPages((old) => moveBlock(old, new Set(ids), index));
        }}
        {...props}
      />
    </div>
  );
}

const tile = (position: number, count = 9) =>
  screen.getByRole("option", { name: new RegExp(`^Page ${position} of ${count}`) });

beforeEach(() => Object.values(spies).forEach((spy) => spy.mockClear()));
afterEach(() => vi.useRealTimers());

describe("PageGrid selection", () => {
  it("toggles by tap and extends with Shift", async () => {
    const { user } = renderUi(<Host count={9} />);
    await user.click(tile(2));
    expect(tile(2)).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Shift>}");
    await user.click(tile(5));
    await user.keyboard("{/Shift}");
    expect(current.selected.sort()).toEqual(["p2", "p3", "p4", "p5"]);
    await user.click(tile(3));
    expect(current.selected.sort()).toEqual(["p2", "p4", "p5"]);
  });

  it("is one tab stop and moves in two dimensions", async () => {
    const { user } = renderUi(<Host count={9} />);
    await user.tab();
    expect(tile(1)).toHaveFocus();
    await user.keyboard("{ArrowRight}{ArrowDown}");
    expect(tile(5)).toHaveFocus();
    await user.keyboard("{Home}");
    expect(tile(1)).toHaveFocus();
    await user.keyboard("{End}");
    expect(tile(9)).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("listbox")).not.toContainElement(document.activeElement as HTMLElement);
  });

  it("selects with Space, Shift+arrows, Ctrl+A and clears with Escape", async () => {
    const { user } = renderUi(<Host count={9} />);
    await user.tab();
    await user.keyboard(" ");
    expect(current.selected).toEqual(["p1"]);
    await user.keyboard("{Shift>}{ArrowRight}{ArrowRight}{ArrowLeft}{/Shift}");
    expect(current.selected.sort()).toEqual(["p1", "p2"]);
    await user.keyboard("{Control>}a{/Control}");
    expect(current.selected).toHaveLength(9);
    await user.keyboard("{Escape}");
    expect(current.selected).toEqual([]);
  });
});

describe("PageGrid commands", () => {
  it("moves with Alt+arrow, keeps focus on the page and announces it", async () => {
    const { user } = renderUi(<Host count={9} />);
    await user.tab();
    await user.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(current.order.slice(0, 3)).toEqual(["p2", "p1", "p3"]);
    expect(screen.getByRole("option", { name: "Page 2 of 9, originally page 1" })).toHaveFocus();
    expect(screen.getByText("1 page moved to position 2")).toBeInTheDocument();
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    expect(current.order[4]).toBe("p1");
    await user.keyboard("{Alt>}{ArrowUp}{ArrowLeft}{ArrowLeft}{/Alt}");
    expect(current.order[0]).toBe("p1");
  });

  it("moves the whole selection together", async () => {
    const { user } = renderUi(<Host count={9} />);
    await user.click(tile(1));
    await user.click(tile(3));
    await user.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(current.order.slice(0, 4)).toEqual(["p2", "p4", "p1", "p3"]);
  });

  it("deletes and rotates the selection, or the focused page without one", async () => {
    const { user } = renderUi(<Host count={9} />);
    await user.tab();
    await user.keyboard("{Delete}r");
    expect(spies.onDelete).toHaveBeenCalledWith(["p1"]);
    expect(spies.onRotate).toHaveBeenCalledWith(["p1"]);
    await user.click(tile(4));
    await user.click(tile(6));
    await user.keyboard("{Delete}");
    expect(spies.onDelete).toHaveBeenLastCalledWith(["p4", "p6"]);
  });

  it("cannot reorder when no move handler is given", async () => {
    const { user } = renderUi(<Host count={9} onMove={undefined} />);
    await user.tab();
    await user.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(current.order[0]).toBe("p1");
  });
});

describe("PageGrid dragging", () => {
  // jsdom has no layout, so the grid falls back to a 360 px wide screen: 104 px tiles, 8 px gaps.
  const at = (x: number, y: number, extra: object = {}) => ({
    clientX: x,
    clientY: y,
    button: 0,
    pointerId: 1,
    isPrimary: true,
    ...extra,
  });

  it("starts after 8 px with a mouse, drops at the nearest gap and is not a click", () => {
    renderUi(<Host count={9} />);
    fireEvent.pointerDown(tile(1), at(20, 40, { pointerType: "mouse" }));
    fireEvent.pointerMove(window, at(25, 40, { pointerType: "mouse" }));
    expect(screen.queryByTestId("page-drag-preview")).toBeNull();
    fireEvent.pointerMove(window, at(335, 40, { pointerType: "mouse" }));
    expect(screen.getByTestId("page-drag-preview")).toBeInTheDocument();
    fireEvent.pointerUp(window, at(335, 40, { pointerType: "mouse" }));
    fireEvent.click(tile(3));
    expect(spies.onMove).toHaveBeenCalledWith(["p1"], 3);
    expect(current.selected).toEqual([]);
  });

  it("needs a 250 ms hold on touch and leaves earlier movement to scrolling", () => {
    vi.useFakeTimers();
    renderUi(<Host count={9} />);
    const touch = { pointerType: "touch" };
    fireEvent.pointerDown(tile(1), at(20, 40, touch));
    fireEvent.pointerMove(window, at(20, 60, touch));
    act(() => vi.advanceTimersByTime(300));
    expect(screen.queryByTestId("page-drag-preview")).toBeNull();
    fireEvent.pointerUp(window, at(20, 60, touch));

    fireEvent.pointerDown(tile(1), at(20, 40, touch));
    act(() => vi.advanceTimersByTime(260));
    expect(screen.getByTestId("page-drag-preview")).toBeInTheDocument();
    fireEvent.pointerMove(window, at(335, 40, touch));
    fireEvent.pointerUp(window, at(335, 40, touch));
    expect(spies.onMove).toHaveBeenCalledWith(["p1"], 3);
  });

  it("carries the selection and cancels with Escape", async () => {
    const { user } = renderUi(<Host count={9} />);
    await user.click(tile(1));
    await user.click(tile(2));
    fireEvent.pointerDown(tile(1), at(20, 40, { pointerType: "mouse" }));
    fireEvent.pointerMove(window, at(300, 40, { pointerType: "mouse" }));
    expect(screen.getByTestId("page-drag-preview")).toHaveTextContent("2 pages");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("page-drag-preview")).toBeNull();
    fireEvent.pointerUp(window, at(300, 40, { pointerType: "mouse" }));
    expect(spies.onMove).not.toHaveBeenCalled();
    expect(current.selected).toEqual(["p1", "p2"]);
  });
});

describe("PageGrid size", () => {
  it("keeps the DOM bounded for 600 pages, also after jumping to the end", async () => {
    const { user, container } = renderUi(<Host count={600} />);
    expect(screen.getAllByRole("option").length).toBeLessThan(40);
    expect(tile(1, 600)).toHaveAttribute("aria-setsize", "600");
    await user.tab();
    await user.keyboard("{End}");
    await waitFor(() => expect(tile(600, 600)).toHaveFocus());
    expect(tile(600, 600)).toHaveAttribute("aria-posinset", "600");
    expect(screen.getAllByRole("option").length).toBeLessThan(40);
    expect(container.querySelectorAll("*").length).toBeLessThan(500);
  });

  it("renders all pages up to 50", () => {
    renderUi(<Host count={50} />);
    expect(screen.getAllByRole("option")).toHaveLength(50);
  });
});

describe("MoveDialog", () => {
  function open(onMove = vi.fn()) {
    const onOpenChange = vi.fn();
    const view = renderUi(
      <MoveDialog isOpen onOpenChange={onOpenChange} pageCount={24} onMove={onMove} />,
    );
    return { ...view, onMove, onOpenChange };
  }

  it("moves after the typed page with Enter", async () => {
    const { user, onMove, onOpenChange } = open();
    const input = screen.getByRole("spinbutton", { name: "Move after page" });
    expect(input).toHaveFocus();
    await user.clear(input);
    await user.type(input, "12{Enter}");
    expect(onMove).toHaveBeenCalledWith(12);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("offers the start and the end, and refuses a page that does not exist", async () => {
    const { user, onMove } = open();
    await user.click(screen.getByRole("button", { name: "Start" }));
    await user.click(screen.getByRole("button", { name: "End" }));
    expect(onMove.mock.calls).toEqual([[0], [24]]);
    const input = screen.getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "30{Enter}");
    expect(onMove).toHaveBeenCalledTimes(2);
    expect(input).toHaveAccessibleDescription(/from 0 to 24/);
  });
});

describe("SelectPagesDialog", () => {
  it("selects the typed pages and stays open for a wrong range", async () => {
    const onSelect = vi.fn();
    const { user } = renderUi(
      <SelectPagesDialog isOpen onOpenChange={() => undefined} pageCount={9} onSelect={onSelect} />,
    );
    const input = screen.getByRole("textbox", { name: "Select pages" });
    await user.type(input, "12{Enter}");
    expect(onSelect).not.toHaveBeenCalled();
    await user.clear(input);
    await user.type(input, "1-2, 9{Enter}");
    expect(onSelect).toHaveBeenCalledWith([1, 2, 9]);
  });
});

describe("SelectionBar", () => {
  it("is one toolbar: arrows move between actions", async () => {
    const onAction = vi.fn();
    const { user } = renderUi(
      <SelectionBar
        actions={[
          { id: "clear", label: "Clear (2)", onAction },
          { id: "delete", label: "Delete", tone: "danger", onAction },
        ]}
      />,
    );
    expect(screen.getByRole("toolbar", { name: "Actions for selected pages" })).toBeInTheDocument();
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "Delete" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onAction).toHaveBeenCalledOnce();
  });
});
