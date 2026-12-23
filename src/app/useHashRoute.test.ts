import { describe, expect, it } from "vitest";

import { parseRoute } from "./useHashRoute";

describe("parseRoute", () => {
  it.each([
    ["", "/"],
    ["#", "/"],
    ["#/", "/"],
    ["#/merge", "/merge"],
    ["#/crop/", "/crop"],
    ["#/split?source=home", "/split"],
  ])("chuẩn hóa %s thành %s", (hash, expected) => {
    expect(parseRoute(hash)).toBe(expected);
  });

  it.each(["#merge", "#main-content", "#?x=1"])("%s không phải là route", (hash) => {
    expect(parseRoute(hash)).toBeNull();
  });
});
