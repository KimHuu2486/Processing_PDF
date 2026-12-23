import { describe, expect, it } from "vitest";

import { selectPages, validatePageSelection } from "./pageSelection";

describe("page selection", () => {
  it("means every page when left out, and keeps the given order", () => {
    expect(selectPages(undefined, 3)).toEqual([0, 1, 2]);
    expect(selectPages([2, 0], 3)).toEqual([2, 0]);
  });

  it.each([[[]], [[1, 1]], [[-1]], [[0.5]]])("rejects %j without a document", (pages) => {
    expect(() => validatePageSelection(pages)).toThrow(expect.objectContaining({ code: "invalid-input" }));
  });

  it("names a page that does not exist", () => {
    expect(() => selectPages([3], 3)).toThrow(
      expect.objectContaining({ info: expect.objectContaining({ message: { key: "core.error.page-missing", params: { page: 4 } } }) }),
    );
  });
});
