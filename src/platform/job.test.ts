import { describe, expect, it } from "vitest";

import { toPercent } from "./job";

describe("toPercent", () => {
  it("reserves the last part of the bar for saving, so 100% means finished", () => {
    expect(toPercent({ phase: "processing", fraction: 0 })).toBe(0);
    expect(toPercent({ phase: "processing", fraction: 1 })).toBe(90);
    expect(toPercent({ phase: "saving", fraction: null })).toBe(95);
  });

  it("shows the whole bar for an upload, which is a step of its own", () => {
    expect(toPercent({ phase: "uploading", fraction: 0.5 })).toBe(50);
    expect(toPercent({ phase: "uploading", fraction: 1 })).toBe(100);
  });

  it("is indeterminate when an amount is unknown", () => {
    expect(toPercent({ phase: "uploading", fraction: null })).toBeUndefined();
    expect(toPercent({ phase: "queued", fraction: null })).toBeUndefined();
  });

  it("clamps fractions outside 0 to 1", () => {
    expect(toPercent({ phase: "processing", fraction: 7 })).toBe(90);
  });
});
