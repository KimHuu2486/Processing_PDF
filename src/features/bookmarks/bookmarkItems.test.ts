import { describe, expect, it } from "vitest";

import type { Bookmark } from "../../pdf/bookmarkTree";
import { flatten, indent, insertAfter, move, outdent, parentsOf, remove, toTree, visible, type BookmarkItem } from "./bookmarkItems";

const node = (title: string, ...children: Bookmark[]): Bookmark => ({ title, pageIndex: 0, bold: true, children });
const tree = [node("a", node("a1", node("a11")), node("a2")), node("b"), node("c", node("c1"))];

/** `a >a1 >>a11` for reading. */
const show = (items: readonly BookmarkItem[]) =>
  items.map(({ depth, content }) => ">".repeat(depth) + content.title).join(" ");
const at = (items: readonly BookmarkItem[], title: string) =>
  items.findIndex(({ content }) => content.title === title);

describe("bookmark items", () => {
  const items = flatten(tree);

  it("turns a tree into a list and back without losing anything", () => {
    expect(show(items)).toBe("a >a1 >>a11 >a2 b c >c1");
    expect(toTree(items)).toEqual(tree);
  });

  it("moves an entry with everything inside it past its neighbour", () => {
    expect(show(move(items, at(items, "a"), 1))).toBe("b a >a1 >>a11 >a2 c >c1");
    expect(show(move(items, at(items, "c"), -1))).toBe("a >a1 >>a11 >a2 c >c1 b");
    expect(show(move(items, at(items, "a1"), 1))).toBe("a >a2 >a1 >>a11 b c >c1");
  });

  it("keeps an entry inside its parent when it is moved", () => {
    expect(move(items, at(items, "a2"), 1)).toBe(items);
    expect(move(items, at(items, "a1"), -1)).toBe(items);
    expect(move(items, at(items, "a"), -1)).toBe(items);
    expect(move(items, at(items, "c"), 1)).toBe(items);
  });

  it("moves an entry into the one before it, and out behind its parent", () => {
    expect(show(indent(items, at(items, "b")))).toBe("a >a1 >>a11 >a2 >b c >c1");
    expect(indent(items, at(items, "a1"))).toBe(items);
    expect(show(outdent(items, at(items, "a1")))).toBe("a >a2 a1 >a11 b c >c1");
    expect(outdent(items, at(items, "a"))).toBe(items);
  });

  it("does not go deeper than a file may", () => {
    let chain: Bookmark = node("64");
    for (let level = 63; level >= 1; level -= 1) chain = node(`${level}`, chain);
    const deep = flatten([node("x"), chain]);
    expect(indent(deep, 1)).toBe(deep);
  });

  it("adds behind an entry at its level, or at the end", () => {
    const added = { title: "new", pageIndex: 1 };
    expect(show(insertAfter(items, at(items, "a1"), added).items)).toBe("a >a1 >>a11 >new >a2 b c >c1");
    expect(show(insertAfter(items, -1, added).items)).toBe("a >a1 >>a11 >a2 b c >c1 new");
  });

  it("deletes an entry with everything inside it", () => {
    expect(show(remove(items, at(items, "a1")))).toBe("a >a2 b c >c1");
  });

  it("finds the entries around another one", () => {
    expect(parentsOf(items, at(items, "a11"))).toEqual([items[1].id, items[0].id]);
    expect(parentsOf(items, at(items, "b"))).toEqual([]);
  });

  it("hides what is inside collapsed entries", () => {
    expect(show(visible(items, new Set([items[0].id])).map(({ item }) => item))).toBe("a b c >c1");
    expect(visible(items, new Set()).map(({ hasChildren }) => hasChildren)).toEqual([true, true, false, false, false, true, false]);
  });
});
