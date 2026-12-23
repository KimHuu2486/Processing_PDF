import { describe, expect, it } from "vitest";

import { readResult, translate } from "../../test/serverTool";
import { pdfToPdfaOperation } from "./operation";

describe("result of PDF to PDF/A", () => {
  it("names the standard and every change", () => {
    const { notes, warnings } = readResult(pdfToPdfaOperation, {
      standard: "PDF/A-2b", asPictures: true, inputDamaged: true, signaturesInvalidated: true, encryptionRemoved: true,
    });
    expect(notes).toEqual([expect.stringContaining("PDF/A-2b")]);
    expect(warnings).toEqual([
      expect.stringContaining("Mỗi trang là một ảnh"),
      expect.stringContaining("Mật khẩu và giới hạn quyền đã được gỡ"),
      expect.stringContaining("Sửa tệp lỗi"),
      expect.stringContaining("chữ ký số"),
    ]);
  });

  it("says what turning pages into pictures costs before it is chosen", () => {
    const text = translate(pdfToPdfaOperation.explain!("validation-failed", { rules: ["6.2"] })!);
    expect(text).toContain("không tìm hoặc sao chép chữ được");
  });
});
