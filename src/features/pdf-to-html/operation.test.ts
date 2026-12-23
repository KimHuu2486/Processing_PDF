import { expect, it } from "vitest";

import { readResult } from "../../test/serverTool";
import { pdfToHtmlOperation } from "./operation";

it("names pages without text", () => {
  const { file, warnings } = readResult(pdfToHtmlOperation, { pages: 2, pictures: 1, pagesWithoutText: [1] });
  expect(file.mimeType).toBe("text/html");
  expect(warnings).toEqual([expect.stringContaining("Trang 1 không có chữ")]);
});
