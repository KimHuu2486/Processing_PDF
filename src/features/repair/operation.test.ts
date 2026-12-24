import { describe, expect, it } from "vitest";

import { readResult } from "../../test/serverTool";
import { repairOperation } from "./operation";

const healthy = {
  damageFound: false, pages: 3, lostPages: 0, emptyPages: [], damagedPages: [], damagedStreams: 0,
  pageTreeRebuilt: false, signaturesInvalidated: false, encrypted: false,
};

describe("result of repair", () => {
  it("does not claim a repair when nothing was damaged", () => {
    const { title, warnings } = readResult(repairOperation, { ...healthy, emptyPages: [2] });
    expect(title).toBe("Không tìm thấy lỗi trong tệp");
    expect(warnings).toEqual([]);
  });

  it("names every loss", () => {
    const { title, notes, warnings } = readResult(repairOperation, {
      damageFound: true, pages: 9, lostPages: 2, emptyPages: [1, 2, 3, 7], damagedPages: [5], damagedStreams: 3,
      pageTreeRebuilt: true, signaturesInvalidated: true, encrypted: true,
    });
    expect(title).toBeUndefined();
    expect(notes).toEqual([expect.stringContaining("giữ nguyên mật khẩu")]);
    expect(warnings).toEqual([
      expect.stringContaining("2 trang có trong danh sách"),
      expect.stringContaining("Trang 1-3, 7 không có nội dung"),
      expect.stringContaining("Trang 5 chỉ khôi phục"),
      expect.stringContaining("3 phần của tệp"),
      expect.stringContaining("Danh sách trang bị hỏng"),
      expect.stringContaining("chữ ký số"),
    ]);
  });
});
