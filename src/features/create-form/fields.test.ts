import { describe, expect, it } from "vitest";

import { type FieldObject, newFields, problemOf, toNewFields } from "./fields";

const page = { width: 600, height: 800 };
const add = (kind: FieldObject["kind"], objects: readonly FieldObject[] = [], taken: string[] = []) =>
  newFields(kind, { objects, taken, pageIndex: 0, page, nameOf: (number) => `${kind} ${number}`, choiceOf: (number) => `Choice ${number}` });
const text = (patch: Partial<FieldObject> = {}): FieldObject => ({ ...add("text")[0], ...patch });

describe("newFields", () => {
  it("gives names that neither this form nor the file uses", () => {
    const [first] = add("text", [], ["text 1"]);
    expect(first.name).toBe("text 2");
    expect(add("text", [first], ["text 1"])[0].name).toBe("text 3");
  });

  it("repeats the size of the last field of its kind, on free space", () => {
    const first = text({ box: { x: 250, y: 380, width: 90, height: 30 } });
    const [second] = add("text", [first]);
    expect(second.box).toMatchObject({ width: 90, height: 30 });
    expect(second.box.y).toBeGreaterThanOrEqual(410);
  });

  it("starts a group with two choices below each other", () => {
    const [one, two] = add("radio");
    expect([one.choice, two.choice]).toEqual(["Choice 1", "Choice 2"]);
    expect(one.field).toBe(two.field);
    expect(two.box.x).toBe(one.box.x);
    expect(two.box.y).toBeGreaterThan(one.box.y + one.box.height);
  });
});

describe("toNewFields", () => {
  it("passes only what suits each kind, in reading order", () => {
    const list = { ...add("list")[0], options: " A \n\nB", allowsSeveral: true, maxLength: 5, box: { x: 10, y: 10, width: 100, height: 60 } };
    const fields = toNewFields([text({ maxLength: 5, value: "x", isRequired: true, label: "Hint" }), list]);
    expect(fields).toEqual([
      { type: "list", name: "list 1", label: "", isRequired: false, place: { pageIndex: 0, ...list.box }, options: ["A", "B"], allowsSeveral: true },
      expect.objectContaining({ type: "text", name: "text 1", label: "Hint", isRequired: true, maxLength: 5, value: "x", isMultiline: false }),
    ]);
  });

  it("makes one field of a group of choices", () => {
    const [field, ...rest] = toNewFields(add("radio"));
    expect(rest).toEqual([]);
    expect(field).toMatchObject({ type: "radio", choices: [{ label: "Choice 1" }, { label: "Choice 2" }] });
  });

  it("leaves out limits that are not set", () => {
    expect(toNewFields([text()])[0]).toMatchObject({ maxLength: undefined, value: undefined });
  });
});

describe("problemOf", () => {
  const keyOf = (objects: readonly FieldObject[], taken: string[] = []) => problemOf(objects, taken)?.key;

  it("finds names and choices that would be refused", () => {
    expect(keyOf([text()])).toBeUndefined();
    expect(keyOf([])).toBe("create-form.missing");
    expect(keyOf([text({ name: " " })])).toBe("create-form.error.name");
    expect(keyOf([text({ name: "a.b" })])).toBe("create-form.error.name");
    expect(keyOf([text(), text({ id: "x", field: "x" })])).toBe("create-form.error.duplicate");
    expect(keyOf([text()], ["text 1"])).toBe("create-form.error.duplicate");
    expect(keyOf([{ ...add("dropdown")[0], options: "\n" }])).toBe("create-form.error.options");
    expect(keyOf([{ ...add("dropdown")[0], options: "A\nA" }])).toBe("create-form.error.options");
    expect(keyOf(add("radio").slice(1))).toBe("create-form.error.options");
    expect(keyOf([text({ value: "abcdef", maxLength: 3 })])).toBe("create-form.error.value");
  });
});
