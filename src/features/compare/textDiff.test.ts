import { describe, expect, it } from "vitest";

import type { TextChange } from "./operation";
import { diffWords } from "./textDiff";

const words = (text: string) => text.split(" ").filter(Boolean);
const rebuild = (changes: readonly TextChange[], without: TextChange["kind"]) =>
  changes.filter(({ kind }) => kind !== without).map(({ text }) => text).join(" ");

describe("diffWords", () => {
  it.each([
    ["", "a b"], ["a b", ""], ["a b c", "a c"], ["a c", "a b c"], ["a b c a b b a", "c b a b a c"], ["x a y", "z a w"],
  ])("turns %j into %j", (before, after) => {
    const changes = diffWords(words(before), words(after));
    expect(rebuild(changes, "added")).toBe(before);
    expect(rebuild(changes, "removed")).toBe(after);
  });

  it("finds a shortest script", () => {
    const changes = diffWords(words("a b c a b b a"), words("c b a b a c"));
    const edited = changes.filter(({ kind }) => kind !== "same").flatMap(({ text }) => words(text));
    expect(edited).toHaveLength(5); // the example of Myers' paper
  });

  it("still rebuilds both texts when they have nothing in common", () => {
    const [before, after] = ["a", "b"].map((letter) => Array.from({ length: 5000 }, (_, index) => `${letter}${index}`));
    expect(diffWords(before, after)).toEqual([
      { kind: "removed", text: before.join(" ") }, { kind: "added", text: after.join(" ") },
    ]);
  });
});
