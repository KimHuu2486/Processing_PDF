import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { readResult } from "../../test/serverTool";
import messages from "./messages.vi";
import { sanitizeOperation } from "./operation";

describe("result of sanitize", () => {
  it("lists what was removed", () => {
    const { notes, warnings } = readResult(sanitizeOperation, {
      removed: { javascript: 2, embeddedFiles: 1, metadata: 0, signatures: 1 },
      structureRemoved: true, layersFlattened: true, inputDamaged: true, encrypted: false,
    });
    expect(notes).toEqual([
      "Đã xóa mã JavaScript: 2", "Đã xóa tệp đính kèm: 1", "Đã xóa chữ ký số: 1", expect.stringContaining("gộp vào trang"),
    ]);
    expect(warnings).toEqual([
      expect.stringContaining("không còn được ký số"),
      expect.stringContaining("trình đọc màn hình"),
      expect.stringContaining("Sửa tệp lỗi"),
    ]);
  });

  it("says when there was nothing to remove", () => {
    expect(readResult(sanitizeOperation, { removed: {} }).notes).toEqual([expect.stringContaining("Không tìm thấy")]);
  });

  it("has a text for every kind of content that the server counts", () => {
    const api = readFileSync("docs/API.md", "utf8");
    const section = api.slice(api.indexOf("### `sanitize`"), api.indexOf("`layersFlattened` means"));
    const kinds = [...section.matchAll(/^\| `(\w+)` \|/gm)].map((match) => match[1]);
    expect(kinds).toHaveLength(12);
    for (const kind of kinds) expect(messages).toHaveProperty([`sanitize.removed-${kind}`]);
  });
});
