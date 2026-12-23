import { describe, expect, it } from "vitest";

import { readResult } from "../../test/serverTool";
import { excelToPdfOperation } from "./operation";

describe("result of Excel to PDF", () => {
  it("says which values come from the saved file", () => {
    const { warnings } = readResult(excelToPdfOperation, { removed: { externalReferences: 1, formulas: 4 } });
    expect(warnings).toEqual([expect.stringContaining("1 ảnh, tệp"), expect.stringContaining("4 công thức")]);
  });
});
