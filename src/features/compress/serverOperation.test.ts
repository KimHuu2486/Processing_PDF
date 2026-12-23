import { describe, expect, it } from "vitest";

import { translate } from "../../test/serverTool";
import type { CompressInput } from "./operation";
import { compressOnServer } from "./serverOperation";

const input = (changes: Partial<CompressInput> = {}): CompressInput => ({
  file: { id: "1", name: "a.pdf", blob: new Blob(["x"]) },
  level: "balanced",
  outputName: "b.pdf",
  useServer: true,
  ...changes,
});
const job = (value: CompressInput) => ({
  tool: typeof compressOnServer.tool === "function" ? compressOnServer.tool(value) : compressOnServer.tool,
  options: compressOnServer.toRequest(value).options,
});
const texts = (report: Record<string, unknown>, value = input()) => {
  const output = compressOnServer.toOutput({ blob: new Blob(["y"]), pages: 1, report }, value);
  return {
    title: output.title && translate(output.title),
    notes: output.notes?.map(translate),
    warnings: output.warnings?.map(translate),
  };
};

describe("compressing on the server", () => {
  it("sends each choice to the tool that does it", () => {
    expect(job(input())).toEqual({ tool: "compress", options: { level: "balanced" } });
    expect(job(input({ level: "strong" }))).toEqual({ tool: "compress", options: { level: "strong" } });
    expect(job(input({ level: "lossless" }))).toEqual({ tool: "optimize", options: undefined });
    expect(job(input({ forWeb: true }))).toEqual({ tool: "linearize", options: undefined });
  });

  it("says when the original was kept", () => {
    expect(texts({ changed: false }).warnings).toEqual([expect.stringContaining("Bản gốc được giữ nguyên")]);
    expect(texts({ changed: true }).warnings).toEqual([]);
  });

  it("names what else changed", () => {
    const { notes, warnings } = texts({ changed: true, encrypted: true, inputDamaged: true, signaturesInvalidated: true });
    expect(notes).toEqual([expect.stringContaining("giữ nguyên mật khẩu")]);
    expect(warnings).toEqual([expect.stringContaining("Sửa tệp lỗi"), expect.stringContaining("Chữ ký")]);
  });

  it("does not call a file for the web smaller", () => {
    expect(texts({ inputDamaged: false }, input({ forWeb: true })).title).toBe("Đã sắp xếp để mở nhanh trên web");
  });
});
