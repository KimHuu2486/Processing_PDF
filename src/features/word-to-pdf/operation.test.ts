import { describe, expect, it } from "vitest";

import { readResult, translate } from "../../test/serverTool";
import { wordToPdfOperation } from "./operation";

describe("result of Word to PDF", () => {
  it("says what was not loaded", () => {
    const { file, warnings } = readResult(wordToPdfOperation, { removed: { externalReferences: 2, fields: 1 } });
    expect(file).toMatchObject({ mimeType: "application/pdf", blob: expect.objectContaining({ type: "application/pdf" }) });
    expect(warnings).toEqual([expect.stringContaining("2 ảnh, tệp"), expect.stringContaining("1 trường")]);
  });

  it("has nothing to say about a simple document", () => {
    expect(readResult(wordToPdfOperation, { removed: { externalReferences: 0, fields: 0 } }).warnings).toEqual([]);
  });

  it("explains that a password looks like a wrong file type", () => {
    expect(translate(wordToPdfOperation.explain!("type-mismatch", {})!)).toContain("có mật khẩu hoặc không phải tệp DOCX");
    expect(wordToPdfOperation.explain!("corrupt-file", {})).toBeUndefined();
  });
});
