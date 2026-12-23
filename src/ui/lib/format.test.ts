import { describe, expect, it } from "vitest";

import { formatBytes, formatElapsed, formatPercent, parseDecimal } from "./format";

describe("format", () => {
  it.each([
    [0, "vi", "0 B"],
    [1023, "en", "1,023 B"],
    [1536, "vi", "1,5 KB"],
    [8.2 * 1024 * 1024, "vi", "8,2 MB"],
    [8.2 * 1024 * 1024, "en", "8.2 MB"],
    [153.4 * 1024 * 1024, "en", "153 MB"],
    [1024 * 1024 - 1, "en", "1 MB"],
  ])("formats %s bytes in %s with a non-breaking space", (bytes, locale, expected) => {
    expect(formatBytes(bytes, locale)).toBe(expected.replace(" ", "\u00a0"));
  });

  it("formats percent and elapsed time", () => {
    expect(formatPercent(57.6, "en")).toBe("58%");
    expect(formatElapsed(24)).toBe("0:24");
    expect(formatElapsed(125.9)).toBe("2:05");
  });

  it.each([
    ["12", 12],
    [" 2,5 ", 2.5],
    ["2.5", 2.5],
    ["-3", -3],
    ["", null],
    ["1,2,3", null],
    ["12mm", null],
  ])("reads %j as %s whichever decimal mark is typed", (text, expected) => {
    expect(parseDecimal(text)).toBe(expected);
  });
});
