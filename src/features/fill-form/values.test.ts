import { describe, expect, it } from "vitest";

import type { ReportedField } from "./operation";
import { changedValues, countChanges, emptyRequired, limitText, spotsOf, valuesFrom } from "./values";

const field = (name: string, patch: Partial<ReportedField> = {}): ReportedField => ({
  name, kind: "text", value: "", options: [], canFill: true, isRequired: false, isMultiline: false, allowsSeveral: false, allowsOther: false,
  isCalculated: false, pages: [0], places: [{ pageIndex: 0, x: 0, y: 0, width: 100, height: 20 }], ...patch,
});

describe("changedValues", () => {
  const fields = [field("a", { value: "x" }), field("list", { kind: "list", value: ["1"] }), field("locked", { canFill: false })];

  it("holds only what differs from the file and can be filled", () => {
    expect(changedValues(fields, { a: "x", list: ["1"], locked: "no", other: "?" })).toEqual({});
    expect(changedValues(fields, { a: "", list: ["1", "2"] })).toEqual({ a: "", list: ["1", "2"] });
  });
});

it("takes the values of another reading of the same form", () => {
  expect(valuesFrom([field("a", { value: "new" }), field("b", { canFill: false, value: "z" })])).toEqual({ a: "new" });
});

it("counts the fields that a step changed", () => {
  const fields = [field("a", { value: "x" }), field("b")];
  expect(countChanges(fields, { a: "y" }, { a: "x", b: "1" })).toBe(2);
  expect(countChanges(fields, {}, { a: "x" })).toBe(0);
});

it("finds required fields that are empty", () => {
  const fields = [
    field("a", { isRequired: true }), field("b", { isRequired: true, kind: "checkbox", value: false }),
    field("c", { isRequired: true, kind: "radio", value: "1" }), field("d", { isRequired: true, kind: "list", value: [] }), field("e"),
  ];
  expect(emptyRequired(fields, { a: "filled" }).map(({ name }) => name)).toEqual(["b", "d"]);
});

it("lists the boxes in reading order, without fields that cannot be filled", () => {
  const at = (x: number, y: number, pageIndex = 0) => ({ pageIndex, x, y, width: 10, height: 10 });
  const fields = [
    field("last", { places: [at(0, 0, 1)] }),
    field("choice", { kind: "radio", places: [{ ...at(50, 5), option: "1" }, { ...at(0, 5), option: "0" }] }),
    field("locked", { canFill: false }),
  ];
  expect(spotsOf(fields).map(({ field: { name }, place }) => [name, place.option])).toEqual([["choice", "0"], ["choice", "1"], ["last", undefined]]);
});

it("counts characters as people do when it cuts text", () => {
  expect(limitText("Nguyễn", 3)).toBe("Ngu");
  expect(limitText("a😀b", 2)).toBe("a😀");
  expect(limitText("abc", undefined)).toBe("abc");
});
