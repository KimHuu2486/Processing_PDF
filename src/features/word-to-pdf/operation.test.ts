import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { readResult, translate } from "../../test/serverTool";
import { excelToPdfOperation } from "../excel-to-pdf/operation";
import { powerpointToPdfOperation } from "../powerpoint-to-pdf/operation";
import { wordToPdfOperation } from "./operation";

describe("result of Word to PDF", () => {
  it("says what was not loaded", () => {
    const { file, warnings } = readResult(wordToPdfOperation, { removed: { externalReferences: 2, fields: 1 } });
    expect(file).toMatchObject({ mimeType: "application/pdf", blob: expect.objectContaining({ type: "application/pdf" }) });
    expect(warnings).toEqual([expect.stringContaining("2 ảnh, tệp"), expect.stringContaining("1 trường")]);
  });

  it("says what was not drawn", () => {
    expect(readResult(wordToPdfOperation, { removed: { equations: 2, charts: 1, smartArt: 3 } }).warnings).toEqual([
      expect.stringContaining("2 công thức toán"),
      expect.stringContaining("1 biểu đồ kiểu mới"),
      expect.stringContaining("3 hình SmartArt"),
    ]);
  });

  it("has a text for every loss that the server counts", () => {
    const api = readFileSync("docs/API.md", "utf8");
    const rows = api.slice(api.indexOf("embedded OLE objects are refused"), api.indexOf("Pictures, shapes, text boxes"));
    const kinds = [...rows.matchAll(/^\| `(\w+)` \|/gm)].map((match) => match[1]);
    expect(kinds).toEqual(expect.arrayContaining(["externalReferences", "equations", "charts", "smartArt"]));
    for (const kind of kinds) {
      const all = [wordToPdfOperation, excelToPdfOperation, powerpointToPdfOperation];
      expect(all.some((operation) => readResult(operation, { removed: { [kind]: 1 } }).warnings.length > 0), kind).toBe(true);
    }
  });

  it("has nothing to say about a simple document", () => {
    expect(readResult(wordToPdfOperation, { removed: { externalReferences: 0, fields: 0 } }).warnings).toEqual([]);
  });

  it("explains that a password looks like a wrong file type", () => {
    expect(translate(wordToPdfOperation.explain!("type-mismatch", {})!)).toContain("có mật khẩu hoặc không phải tệp DOCX");
    expect(wordToPdfOperation.explain!("corrupt-file", {})).toBeUndefined();
  });
});
