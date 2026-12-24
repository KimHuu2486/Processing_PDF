import { describe, expect, it } from "vitest";

import { readResult } from "../../test/serverTool";
import { pdfToWordOperation } from "./operation";

describe("result of PDF to Word", () => {
  it("names pages without text and unreadable characters", () => {
    const { file, warnings } = readResult(pdfToWordOperation, { pagesWithoutText: [2, 3], unreadableCharacters: 7 });
    expect(file.mimeType).toContain("wordprocessingml");
    expect(warnings).toEqual([expect.stringContaining("Trang 2-3"), expect.stringContaining("7 ký tự")]);
  });
});
