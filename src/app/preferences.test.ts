import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readList, recordRecent, togglePinned } from "./preferences";

describe("tool preferences", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("keeps the newest tool first, once, and only a few", () => {
    ["a", "b", "c", "a", "d", "e", "f", "g", "h", "i"].forEach(recordRecent);
    expect(readList("recent")).toEqual(["i", "h", "g", "f", "e", "d", "a", "c"]);
  });

  it("pins and unpins", () => {
    togglePinned("merge", true);
    togglePinned("crop", true);
    togglePinned("crop", true);
    expect(readList("pinned")).toEqual(["merge", "crop"]);
    togglePinned("merge", false);
    expect(readList("pinned")).toEqual(["crop"]);
  });

  it.each(["{", '{"a":1}', "[1,null]", '"merge"'])("ignores damaged storage: %s", (stored) => {
    localStorage.setItem("pdf-tools.pinned", stored);
    expect(readList("pinned")).toEqual([]);
  });

  it("works for this page when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => togglePinned("merge", true)).not.toThrow();
  });
});
