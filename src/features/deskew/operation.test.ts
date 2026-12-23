import { describe, expect, it } from "vitest";

import { readResult } from "../../test/serverTool";
import { deskewOperation } from "./operation";

describe("result of deskew", () => {
  it("counts the pages it turned and names those it could not measure", () => {
    const pages = [
      { page: 1, angle: 2.5, changed: true },
      { page: 2, angle: null, changed: false },
      { page: 3, angle: 0, changed: false },
    ];
    const { title, notes, warnings } = readResult(deskewOperation, { changed: true, signaturesInvalidated: true, pages });
    expect(title).toBe("Đã chỉnh thẳng 1 trang");
    expect(notes).toEqual(["Trang đã chỉnh: 1."]);
    expect(warnings).toEqual([expect.stringContaining("trang 2"), expect.stringContaining("chữ ký số")]);
  });

  it("says when nothing had to change", () => {
    const pages = [{ page: 1, angle: 0.1, changed: false }];
    const { title, notes, warnings } = readResult(deskewOperation, { changed: false, signaturesInvalidated: false, pages });
    expect(title).toBe("Không có trang nào cần chỉnh");
    expect(notes).toEqual(["Tệp kết quả giống hệt tệp gốc."]);
    expect(warnings).toEqual([]);
  });
});
