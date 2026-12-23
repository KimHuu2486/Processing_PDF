import { describe, expect, it } from "vitest";

import { readResult } from "../../test/serverTool";
import { powerpointToPdfOperation } from "./operation";

describe("result of PowerPoint to PDF", () => {
  it("says what was not loaded", () => {
    expect(readResult(powerpointToPdfOperation, { removed: { externalReferences: 3 } }).warnings).toEqual([
      expect.stringContaining("3 ảnh, tệp"),
    ]);
  });
});
