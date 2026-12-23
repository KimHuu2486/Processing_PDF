import { expect, it } from "vitest";

import { readResult } from "../../test/serverTool";
import { pdfToExcelOperation } from "./operation";

it("counts the tables", () => {
  const { file, title } = readResult(pdfToExcelOperation, { pages: 4, tables: 3 });
  expect(file.mimeType).toContain("spreadsheetml");
  expect(title).toBe("Đã lấy 3 bảng, mỗi bảng một trang tính");
});
