import { describe, expect, it } from "vitest";

import { changeKinds, shortened } from "./findings";
import type { PageComparison } from "./operation";

const page = (change: Partial<PageComparison>): PageComparison => ({
  status: "changed", text: [], regions: [], changedShare: 0, ...change,
});
const region = { x: 0, y: 0, width: 1, height: 1 };

describe("changeKinds", () => {
  it("names what changed once", () => {
    expect(changeKinds(page({ status: "added" }))).toEqual(["added"]);
    expect(changeKinds(page({ text: [{ kind: "added", text: "a" }], regions: [region] }))).toEqual(["text"]);
    expect(changeKinds(page({ regions: [region] }))).toEqual(["look"]);
    expect(changeKinds(page({ sizeChanged: true }))).toEqual(["size"]);
    expect(changeKinds(page({ sizeChanged: true, regions: [region] }))).toEqual(["size", "look"]);
  });
});

describe("shortened", () => {
  const long = Array.from({ length: 40 }, (_, index) => `w${index}`).join(" ");

  it("keeps the words next to a change", () => {
    expect(shortened(long, false, false)).toBe("w0 w1 w2 w3 w4 w5 … w34 w35 w36 w37 w38 w39");
    expect(shortened(long, true, false)).toBe("… w34 w35 w36 w37 w38 w39");
    expect(shortened(long, false, true)).toBe("w0 w1 w2 w3 w4 w5 …");
  });

  it("leaves short text alone", () => {
    expect(shortened("a b c", false, false)).toBe("a b c");
  });
});
