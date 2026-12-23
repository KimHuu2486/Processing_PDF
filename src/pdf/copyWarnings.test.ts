import { describe, expect, it } from "vitest";

import { describeCopyWarnings } from "./copyWarnings";

describe("describeCopyWarnings", () => {
  it("gives one message per kind and shortens consecutive pages", () => {
    expect(
      describeCopyWarnings([
        { code: "form-detached", page: 5 },
        { code: "link-target-removed", page: 1 },
        { code: "form-detached", page: 1 },
        { code: "form-detached", page: 2 },
        { code: "form-detached", page: 3 },
      ]),
    ).toEqual([
      { key: "core.copy.form-detached", params: { pages: "1–3, 5" } },
      { key: "core.copy.link-target-removed", params: { pages: "1" } },
    ]);
  });

  it("uses one generic message for codes it does not know", () => {
    expect(
      describeCopyWarnings([
        { code: "from-the-future", page: 2 },
        { code: "also-new", page: 2 },
        { code: "toString", page: 4 },
      ]),
    ).toEqual([{ key: "core.copy.other", params: { pages: "2, 4" } }]);
  });

  it("says plainly that content of removed pages may remain", () => {
    expect(describeCopyWarnings([{ code: "unused-resources-kept", page: 1 }])).toEqual([
      { key: "core.copy.unused-resources-kept", params: { pages: "1" } },
    ]);
  });

  it("is empty without warnings", () => {
    expect(describeCopyWarnings([])).toEqual([]);
  });
});
