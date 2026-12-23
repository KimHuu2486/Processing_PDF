import type { Message } from "../../platform/messages";
import { type Box, findFreePlace, moveBox, type Size } from "../shared/editor/boxMath";
import { readingOrder } from "../shared/editor/readingOrder";
import type { EditorObject } from "../shared/editor/useEditorObjects";
import { FIELD_LIMITS, message, type NewField } from "./operation";

export type NewFieldKind = NewField["type"];
export const FIELD_KINDS = ["text", "checkbox", "dropdown", "radio", "list", "signature"] as const satisfies readonly NewFieldKind[];

/** A field on the page. Each choice of a `radio` field is an object of its own, and they share `field`. */
export interface FieldObject extends EditorObject {
  readonly kind: NewFieldKind;
  readonly field: string;
  readonly name: string;
  readonly label: string;
  readonly isRequired: boolean;
  /** Radio only. */
  readonly choice: string;
  /** One per line, as typed. Dropdown and list. */
  readonly options: string;
  readonly isMultiline: boolean;
  readonly allowsOther: boolean;
  readonly allowsSeveral: boolean;
  /** 0 for no limit. */
  readonly maxLength: number;
  /** Text only. */
  readonly value: string;
}

const SIZES: Record<NewFieldKind, Size> = {
  text: { width: 200, height: 24 },
  checkbox: { width: 18, height: 18 },
  radio: { width: 18, height: 18 },
  dropdown: { width: 200, height: 24 },
  list: { width: 200, height: 72 },
  signature: { width: 200, height: 56 },
};
const CHOICE_GAP = 10;

export interface NewFieldContext {
  objects: readonly FieldObject[];
  /** Names that the file uses already. */
  taken: readonly string[];
  pageIndex: number;
  page: Size;
  nameOf: (number: number) => string;
  choiceOf: (number: number) => string;
}

const normal = (name: string) => name.trim().normalize("NFC");

export function newFields(kind: NewFieldKind, { objects, taken, pageIndex, page, nameOf, choiceOf }: NewFieldContext): FieldObject[] {
  const used = new Set([...taken, ...objects.map(({ name }) => name)].map(normal));
  let number = 1;
  while (used.has(normal(nameOf(number)))) number += 1;
  const { width, height } = objects.filter((object) => object.kind === kind).at(-1)?.box ?? SIZES[kind];
  const count = kind === "radio" ? 2 : 1;
  const step = height + CHOICE_GAP;
  const space = { width, height: height + (count - 1) * step };
  const taking = objects.filter((object) => object.pageIndex === pageIndex).map(({ box }) => box);
  const { x, y } = findFreePlace(space, page, taking);
  const field = crypto.randomUUID();
  return Array.from({ length: count }, (_, index) => ({
    id: index === 0 ? field : crypto.randomUUID(),
    field, kind, pageIndex, name: nameOf(number), label: "", isRequired: false,
    box: { x, y: y + index * step, width, height },
    choice: kind === "radio" ? choiceOf(index + 1) : "",
    options: kind === "dropdown" || kind === "list" ? [1, 2, 3].map(choiceOf).join("\n") : "",
    isMultiline: false, allowsOther: false, allowsSeveral: false, maxLength: 0, value: "",
  }));
}

/** One more choice of the same field, below the last one. */
export function nextChoice(object: FieldObject, objects: readonly FieldObject[], page: Size, choiceOf: (number: number) => string): FieldObject {
  const group = objects.filter(({ field }) => field === object.field);
  const last = group[group.length - 1];
  const used = new Set(group.map(({ choice }) => choice.trim()));
  let number = group.length + 1;
  while (used.has(choiceOf(number))) number += 1;
  const box: Box = moveBox(last.box, 0, last.box.height + CHOICE_GAP, page);
  return { ...last, id: crypto.randomUUID(), choice: choiceOf(number), box };
}

const linesOf = (options: string) => options.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

/** The objects of each field, in reading order. */
function groups(objects: readonly FieldObject[]): FieldObject[][] {
  const found = new Map<string, FieldObject[]>();
  for (const object of readingOrder(objects)) found.set(object.field, [...(found.get(object.field) ?? []), object]);
  return [...found.values()];
}

export const countFields = (objects: readonly FieldObject[]) => new Set(objects.map(({ field }) => field)).size;

/** In reading order, which is the order in which the Tab key goes through the form. */
export function toNewFields(objects: readonly FieldObject[]): NewField[] {
  return groups(objects).map((group): NewField => {
    const [{ kind, name, label, isRequired, pageIndex, box, ...rest }] = group;
    const base = { name, label, isRequired };
    const place = { pageIndex, ...box };
    switch (kind) {
      case "text":
        return { ...base, type: kind, place, isMultiline: rest.isMultiline, maxLength: rest.maxLength || undefined, value: rest.value || undefined };
      case "radio":
        return { ...base, type: kind, choices: group.map((item) => ({ label: item.choice.trim(), place: { pageIndex: item.pageIndex, ...item.box } })) };
      case "dropdown":
        return { ...base, type: kind, place, options: linesOf(rest.options), allowsOther: rest.allowsOther };
      case "list":
        return { ...base, type: kind, place, options: linesOf(rest.options), allowsSeveral: rest.allowsSeveral };
      default:
        return { ...base, type: kind, place };
    }
  });
}

export function isNameTaken(object: FieldObject, objects: readonly FieldObject[], taken: readonly string[]): boolean {
  const name = normal(object.name);
  return taken.some((other) => normal(other) === name) || objects.some((other) => other.field !== object.field && normal(other.name) === name);
}

/** What the user has to change first, in the words of the operation. */
export function problemOf(objects: readonly FieldObject[], taken: readonly string[]): Message | null {
  if (objects.length === 0) return message("create-form.missing");
  for (const group of groups(objects)) {
    const [field] = group;
    const { kind, name, maxLength, value } = field;
    if (!name.trim() || normal(name).length > FIELD_LIMITS.name || name.includes(".")) return message("create-form.error.name", { max: FIELD_LIMITS.name });
    if (isNameTaken(field, objects, taken)) return message("create-form.error.duplicate", { name });
    if (kind === "radio" || kind === "dropdown" || kind === "list") {
      const options = kind === "radio" ? group.map(({ choice }) => choice.trim()) : linesOf(field.options);
      const min = kind === "radio" ? 2 : 1;
      if (options.length < min || options.length > FIELD_LIMITS.options || options.includes("") || new Set(options).size !== options.length) {
        return message("create-form.error.options", { name, min });
      }
    }
    if (kind === "text" && maxLength > 0 && [...value.normalize("NFC")].length > maxLength) return message("create-form.error.value", { name });
  }
  return null;
}
